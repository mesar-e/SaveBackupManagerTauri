use std::collections::{HashMap, HashSet};
use std::fs::{self, File};
use std::io::{BufReader, Read, Write};
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use chrono::{NaiveDate, NaiveDateTime, NaiveTime, TimeZone, Utc};
use walkdir::WalkDir;
use zip::{DateTime as ZipDateTime, ZipArchive};

use crate::engine::archive::{create_backup_archive, read_metadata_from_zip, META_ENTRY_NAME};
use crate::engine::hasher::normalize_rel_path;
use crate::engine::locks::check_locks;
use crate::engine::sanitizer::{sandbox_game_dir, slot_leaf_name};
use crate::error::{AppError, AppResult};
use crate::models::{
    CompressionLevel, GameEntry, ProgressEvent, SandboxRestoreResult, SnapshotMetadata,
};

const COPY_BUFFER_SIZE: usize = 64 * 1024;

/// Strictly validates that `rel` contains only safe normal path components and resolves inside `root`.
pub fn safe_join(root: &Path, rel: &str) -> AppResult<PathBuf> {
    if rel.is_empty() {
        return Err(AppError::Security("Empty archive entry path.".into()));
    }
    if rel.starts_with('/') || rel.starts_with('\\') {
        return Err(AppError::Security(format!(
            "Absolute archive entry rejected: '{rel}'"
        )));
    }
    // Reject Windows drive-letter prefixes (e.g. "C:foo" or "C:/foo") even on Unix hosts.
    let bytes = rel.as_bytes();
    if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
        return Err(AppError::Security(format!(
            "Drive-prefixed archive entry rejected: '{rel}'"
        )));
    }

    let normalized = rel.replace('\\', "/");
    let mut dest = root.to_path_buf();
    let mut pushed_any = false;

    for part in normalized.split('/') {
        if part.is_empty() || part == "." {
            continue;
        }
        if part == ".." {
            return Err(AppError::Security(format!(
                "Path traversal archive entry rejected: '{rel}'"
            )));
        }
        let comp_path = Path::new(part);
        let mut comps = comp_path.components();
        match (comps.next(), comps.next()) {
            (Some(Component::Normal(seg)), None) => {
                dest.push(seg);
                pushed_any = true;
            }
            _ => {
                return Err(AppError::Security(format!(
                    "Unsafe archive entry component rejected: '{rel}'"
                )));
            }
        }
    }

    if !pushed_any || !dest.starts_with(root) {
        return Err(AppError::Security(format!(
            "Archive entry escapes target root: '{rel}'"
        )));
    }

    Ok(dest)
}

fn parse_slot_entry(entry_name: &str) -> Option<(usize, String)> {
    if entry_name == META_ENTRY_NAME || entry_name.ends_with('/') {
        return None;
    }
    let normalized = entry_name.replace('\\', "/");
    let rest = normalized.strip_prefix("slots/")?;
    let (idx_str, rel) = rest.split_once('/')?;
    let slot_idx = idx_str.parse::<usize>().ok()?;
    if rel.is_empty() {
        return None;
    }
    Some((slot_idx, rel.to_string()))
}

fn zip_datetime_to_system_time(dt: Option<ZipDateTime>) -> Option<SystemTime> {
    let dt = dt?;
    let date = NaiveDate::from_ymd_opt(dt.year() as i32, dt.month() as u32, dt.day() as u32)?;
    let time = NaiveTime::from_hms_opt(dt.hour() as u32, dt.minute() as u32, dt.second() as u32)?;
    let naive = NaiveDateTime::new(date, time);
    let utc = Utc.from_utc_datetime(&naive);
    let secs = utc.timestamp();
    if secs >= 0 {
        Some(UNIX_EPOCH + Duration::from_secs(secs as u64))
    } else {
        Some(UNIX_EPOCH - Duration::from_secs(secs.unsigned_abs()))
    }
}

fn slot_has_live_files(path: &Path) -> bool {
    if !path.exists() {
        return false;
    }
    if path.is_file() {
        return true;
    }
    WalkDir::new(path)
        .follow_links(false)
        .into_iter()
        .flatten()
        .any(|e| e.file_type().is_file())
}

fn validate_all_entries(
    archive: &mut ZipArchive<BufReader<File>>,
    target_roots: &HashMap<usize, PathBuf>,
) -> AppResult<Vec<(usize, usize, String)>> {
    let mut validated = Vec::new();
    for i in 0..archive.len() {
        let entry = archive
            .by_index_raw(i)
            .map_err(|e| AppError::Other(e.to_string()))?;
        let name = entry.name().to_string();
        if name == META_ENTRY_NAME || name.ends_with('/') {
            continue;
        }
        let Some((slot_idx, rel)) = parse_slot_entry(&name) else {
            continue;
        };
        if let Some(root) = target_roots.get(&slot_idx) {
            let _ = safe_join(root, &rel)?;
            validated.push((i, slot_idx, rel));
        } else {
            // Still validate entry path safety even if slot index is unmapped.
            let _ = safe_join(Path::new("_validate"), &rel)?;
        }
    }
    Ok(validated)
}

fn remove_orphans(slot_root: &Path, expected_rel_paths: &HashSet<String>) -> AppResult<()> {
    if !slot_root.exists() || slot_root.is_file() {
        return Ok(());
    }

    let mut files_to_remove = Vec::new();
    let mut dirs = Vec::new();

    for entry in WalkDir::new(slot_root).follow_links(false) {
        let entry = entry.map_err(|e| std::io::Error::other(e.to_string()))?;
        let path = entry.path();
        if path == slot_root {
            continue;
        }
        if entry.file_type().is_file() {
            let rel = path
                .strip_prefix(slot_root)
                .map_err(|e| std::io::Error::other(e.to_string()))?;
            let norm = normalize_rel_path(rel);
            if !expected_rel_paths.contains(&norm) {
                files_to_remove.push(path.to_path_buf());
            }
        } else if entry.file_type().is_dir() {
            dirs.push(path.to_path_buf());
        }
    }

    for f in files_to_remove {
        let _ = fs::remove_file(f);
    }

    // Remove empty directories deepest-first.
    dirs.sort_by_key(|d| std::cmp::Reverse(d.components().count()));
    for d in dirs {
        let is_empty = fs::read_dir(&d)
            .map(|mut it| it.next().is_none())
            .unwrap_or(false);
        if is_empty {
            let _ = fs::remove_dir(&d);
        }
    }

    Ok(())
}

fn build_sandbox_slot_roots(
    sandbox_root: &Path,
    meta: &SnapshotMetadata,
) -> HashMap<usize, PathBuf> {
    let mut roots = HashMap::new();
    if meta.slots.len() <= 1 {
        let idx = meta.slots.first().map(|s| s.index).unwrap_or(0);
        roots.insert(idx, sandbox_root.to_path_buf());
        return roots;
    }

    let mut used_names: HashSet<String> = HashSet::new();
    for slot in &meta.slots {
        let base = slot_leaf_name(&slot.original_path, slot.index);
        let mut candidate = base.clone();
        let mut counter = 2usize;
        while used_names.contains(&candidate.to_ascii_lowercase()) {
            candidate = format!("{base}_{counter}");
            counter += 1;
        }
        used_names.insert(candidate.to_ascii_lowercase());
        roots.insert(slot.index, sandbox_root.join(candidate));
    }
    roots
}

struct ExtractContext<'a> {
    target_roots: &'a HashMap<usize, PathBuf>,
    single_file_slots: &'a HashSet<usize>,
    total_bytes: u64,
    operation_id: &'a str,
    cancel_flag: &'a AtomicBool,
}

fn extract_entries<F>(
    archive: &mut ZipArchive<BufReader<File>>,
    validated: &[(usize, usize, String)],
    ctx: &ExtractContext<'_>,
    mut on_progress: F,
) -> AppResult<usize>
where
    F: FnMut(ProgressEvent),
{
    let total_files = validated.len();
    let mut processed_bytes = 0u64;
    let mut buf = vec![0u8; COPY_BUFFER_SIZE];

    for (pos, (zip_idx, slot_idx, rel)) in validated.iter().enumerate() {
        if ctx.cancel_flag.load(Ordering::Relaxed) {
            return Err(AppError::Cancelled("Restore cancelled by user.".into()));
        }

        let Some(root) = ctx.target_roots.get(slot_idx) else {
            continue;
        };

        let dest_path = if ctx.single_file_slots.contains(slot_idx) {
            root.clone()
        } else {
            safe_join(root, rel)?
        };

        if let Some(parent) = dest_path.parent() {
            fs::create_dir_all(parent)?;
            if !ctx.single_file_slots.contains(slot_idx) {
                fs::create_dir_all(root)?;
                let canon_root = fs::canonicalize(root)?;
                let canon_parent = fs::canonicalize(parent)?;
                if !canon_parent.starts_with(&canon_root) {
                    return Err(AppError::Security(format!(
                        "Refusing to extract through symlink outside target root: '{rel}'"
                    )));
                }
            }
        }

        if let Ok(existing_meta) = fs::symlink_metadata(&dest_path) {
            if existing_meta.file_type().is_symlink() {
                return Err(AppError::Security(format!(
                    "Refusing to overwrite symlink during restore: '{rel}'"
                )));
            }
        }

        let mut entry = archive
            .by_index(*zip_idx)
            .map_err(|e| AppError::Other(e.to_string()))?;
        let mtime = zip_datetime_to_system_time(entry.last_modified());

        let mut out = File::create(&dest_path)?;
        let copy_res: AppResult<()> = (|| {
            loop {
                if ctx.cancel_flag.load(Ordering::Relaxed) {
                    return Err(AppError::Cancelled("Restore cancelled by user.".into()));
                }
                let read = entry.read(&mut buf)?;
                if read == 0 {
                    break;
                }
                out.write_all(&buf[..read])?;
                processed_bytes = processed_bytes.saturating_add(read as u64);
            }
            out.sync_all()?;
            Ok(())
        })();
        if let Err(err) = copy_res {
            drop(out);
            let _ = fs::remove_file(&dest_path);
            return Err(err);
        }

        if let Some(st) = mtime {
            let _ = out.set_modified(st);
        }

        on_progress(ProgressEvent {
            operation_id: ctx.operation_id.to_string(),
            processed_files: pos + 1,
            total_files,
            processed_bytes,
            total_bytes: ctx.total_bytes,
            current_file: rel.clone(),
        });
    }

    Ok(total_files)
}

#[allow(clippy::too_many_arguments)]
pub fn restore_snapshot<F>(
    backup_root: &Path,
    game: &GameEntry,
    zip_path: &Path,
    compression: CompressionLevel,
    check_processes: bool,
    operation_id: &str,
    cancel_flag: &AtomicBool,
    on_progress: F,
) -> AppResult<()>
where
    F: FnMut(ProgressEvent),
{
    if !zip_path.exists() {
        return Err(AppError::NotFound(format!(
            "Snapshot '{}' not found.",
            zip_path.display()
        )));
    }

    let save_paths: Vec<PathBuf> = game.save_paths.iter().map(PathBuf::from).collect();
    let lock_report = check_locks(&game.process_names, &save_paths, check_processes, true);
    if lock_report.is_locked() {
        return Err(AppError::Locked {
            message: "Game is running or save files are locked.".into(),
            report: lock_report,
        });
    }

    let meta = read_metadata_from_zip(zip_path)?;
    let mut target_roots: HashMap<usize, PathBuf> = HashMap::new();
    let mut single_file_slots: HashSet<usize> = HashSet::new();

    for slot in &meta.slots {
        let target = PathBuf::from(&slot.original_path);
        if target.is_file() {
            single_file_slots.insert(slot.index);
        }
        target_roots.insert(slot.index, target);
    }

    // Validate every ZIP entry BEFORE creating pre-restore or mutating disk.
    let file = File::open(zip_path)?;
    let mut archive =
        ZipArchive::new(BufReader::new(file)).map_err(|e| AppError::Other(e.to_string()))?;
    let validated = validate_all_entries(&mut archive, &target_roots)?;

    // If any live save files exist at target paths, create automatic pre-restore safety backup.
    let has_live_files = target_roots.values().any(|p| slot_has_live_files(p));
    if has_live_files {
        let mut live_game = game.clone();
        live_game.save_paths = meta.slots.iter().map(|s| s.original_path.clone()).collect();
        create_backup_archive(
            backup_root,
            &live_game,
            &meta.profile_name,
            Some("Automatic backup before restore".into()),
            compression,
            true,
            true,
            false,
            operation_id,
            cancel_flag,
            |_| {},
        )?;
    }

    // Group expected relative paths per slot for clean-replace orphan removal.
    let mut expected_by_slot: HashMap<usize, HashSet<String>> = HashMap::new();
    for (_, slot_idx, rel) in &validated {
        expected_by_slot
            .entry(*slot_idx)
            .or_default()
            .insert(rel.clone());
    }

    for (slot_idx, root) in &target_roots {
        if single_file_slots.contains(slot_idx) {
            continue;
        }
        let expected = expected_by_slot.get(slot_idx).cloned().unwrap_or_default();
        remove_orphans(root, &expected)?;
    }

    let ctx = ExtractContext {
        target_roots: &target_roots,
        single_file_slots: &single_file_slots,
        total_bytes: meta.uncompressed_bytes,
        operation_id,
        cancel_flag,
    };
    extract_entries(&mut archive, &validated, &ctx, on_progress)?;

    Ok(())
}

pub fn restore_to_sandbox<F>(
    backup_root: &Path,
    game: &GameEntry,
    zip_path: &Path,
    operation_id: &str,
    cancel_flag: &AtomicBool,
    on_progress: F,
) -> AppResult<SandboxRestoreResult>
where
    F: FnMut(ProgressEvent),
{
    if !zip_path.exists() {
        return Err(AppError::NotFound(format!(
            "Snapshot '{}' not found.",
            zip_path.display()
        )));
    }

    let meta = read_metadata_from_zip(zip_path)?;
    let sandbox_root = sandbox_game_dir(backup_root, &game.name);
    let slot_roots = build_sandbox_slot_roots(&sandbox_root, &meta);

    // Validate all entries BEFORE wiping or writing sandbox directory.
    let file = File::open(zip_path)?;
    let mut archive =
        ZipArchive::new(BufReader::new(file)).map_err(|e| AppError::Other(e.to_string()))?;
    let validated = validate_all_entries(&mut archive, &slot_roots)?;

    // Clean-replace existing sandbox folder for this game.
    if sandbox_root.exists() {
        fs::remove_dir_all(&sandbox_root)?;
    }
    fs::create_dir_all(&sandbox_root)?;

    let empty_single = HashSet::new();
    let ctx = ExtractContext {
        target_roots: &slot_roots,
        single_file_slots: &empty_single,
        total_bytes: meta.uncompressed_bytes,
        operation_id,
        cancel_flag,
    };
    let restored_files = extract_entries(&mut archive, &validated, &ctx, on_progress)?;

    Ok(SandboxRestoreResult {
        sandbox_dir: sandbox_root.to_string_lossy().into_owned(),
        restored_files,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::engine::archive::list_snapshots;
    use crate::models::SnapshotSlot;
    use tempfile::TempDir;
    use zip::write::SimpleFileOptions;
    use zip::ZipWriter;

    fn make_game(name: &str, paths: Vec<PathBuf>) -> GameEntry {
        GameEntry {
            id: "game".into(),
            name: name.into(),
            save_paths: paths
                .into_iter()
                .map(|p| p.to_string_lossy().into_owned())
                .collect(),
            process_names: vec![],
            active_profile: "Default".into(),
            profiles: vec!["Default".into()],
            is_custom_game: true,
            is_user_customized: true,
            steam_app_id: None,
            custom_cover_path: None,
        }
    }

    #[test]
    fn safe_join_rejects_zip_slip_vectors() {
        let root = Path::new("/tmp/root");
        assert!(safe_join(root, "../../evil.txt").is_err());
        assert!(safe_join(root, "/etc/passwd").is_err());
        assert!(safe_join(root, "\\windows\\system32").is_err());
        assert!(safe_join(root, "C:/Windows/evil.dll").is_err());
        assert!(safe_join(root, "slots/../secret").is_err());
        assert!(safe_join(root, "").is_err());
        assert_eq!(
            safe_join(root, "sub/save.dat").unwrap(),
            PathBuf::from("/tmp/root/sub/save.dat")
        );
    }

    #[test]
    fn live_restore_creates_pre_restore_removes_orphans_and_restores_mtime() {
        let tmp = TempDir::new().unwrap();
        let saves = tmp.path().join("saves");
        let backups = tmp.path().join("backups");
        fs::create_dir_all(&saves).unwrap();

        let save_file = saves.join("progress.sav");
        fs::write(&save_file, b"v1-clean").unwrap();
        let past_time = UNIX_EPOCH + Duration::from_secs(1_700_000_000);
        let f = fs::OpenOptions::new().write(true).open(&save_file).unwrap();
        f.set_modified(past_time).unwrap();
        drop(f);

        let game = make_game("Demo Game", vec![saves.clone()]);
        let cancel = AtomicBool::new(false);

        let snap = create_backup_archive(
            &backups,
            &game,
            "Default",
            Some("v1".into()),
            CompressionLevel::Fastest,
            false,
            false,
            false,
            "op-b",
            &cancel,
            |_| {},
        )
        .unwrap();

        // Modify live save and add orphan file
        fs::write(&save_file, b"v2-corrupted").unwrap();
        let orphan = saves.join("orphan.tmp");
        fs::write(&orphan, b"junk").unwrap();
        let orphan_dir = saves.join("orphan_dir");
        fs::create_dir_all(&orphan_dir).unwrap();

        restore_snapshot(
            &backups,
            &game,
            Path::new(&snap.zip_path),
            CompressionLevel::Fastest,
            false,
            "op-r",
            &cancel,
            |_| {},
        )
        .unwrap();

        assert_eq!(fs::read(&save_file).unwrap(), b"v1-clean");
        assert!(!orphan.exists());
        assert!(!orphan_dir.exists());

        // DOS timestamps have 2-second granularity
        let restored_mtime = fs::metadata(&save_file).unwrap().modified().unwrap();
        let restored_secs = restored_mtime.duration_since(UNIX_EPOCH).unwrap().as_secs() as i64;
        let expected_secs = past_time.duration_since(UNIX_EPOCH).unwrap().as_secs() as i64;
        assert!((restored_secs - expected_secs).abs() <= 2);

        // Pre-restore backup was automatically created
        let snaps = list_snapshots(&backups, &game.name, "Default").unwrap();
        assert!(snaps.iter().any(|s| s.metadata.is_pre_restore));
    }

    #[test]
    fn live_restore_skips_pre_restore_when_live_dir_is_empty() {
        let tmp = TempDir::new().unwrap();
        let saves = tmp.path().join("saves");
        let backups = tmp.path().join("backups");
        fs::create_dir_all(&saves).unwrap();
        fs::write(saves.join("a.sav"), b"hello").unwrap();

        let game = make_game("Empty Test", vec![saves.clone()]);
        let cancel = AtomicBool::new(false);
        let snap = create_backup_archive(
            &backups,
            &game,
            "Default",
            None,
            CompressionLevel::Fastest,
            false,
            false,
            false,
            "op-1",
            &cancel,
            |_| {},
        )
        .unwrap();

        // Wipe live directory
        fs::remove_dir_all(&saves).unwrap();
        fs::create_dir_all(&saves).unwrap();

        restore_snapshot(
            &backups,
            &game,
            Path::new(&snap.zip_path),
            CompressionLevel::Fastest,
            false,
            "op-2",
            &cancel,
            |_| {},
        )
        .unwrap();

        assert_eq!(fs::read(saves.join("a.sav")).unwrap(), b"hello");
        let snaps = list_snapshots(&backups, &game.name, "Default").unwrap();
        assert!(!snaps.iter().any(|s| s.metadata.is_pre_restore));
    }

    #[test]
    fn sandbox_restore_single_slot_is_1_to_1_and_multi_slot_uses_leaf_names() {
        let tmp = TempDir::new().unwrap();
        let slot0 = tmp.path().join("Saves");
        let slot1 = tmp.path().join("Configs");
        let backups = tmp.path().join("backups");
        fs::create_dir_all(slot0.join("nested")).unwrap();
        fs::create_dir_all(&slot1).unwrap();
        fs::write(slot0.join("nested/main.sav"), b"main").unwrap();
        fs::write(slot1.join("settings.ini"), b"ini").unwrap();

        let cancel = AtomicBool::new(false);

        // Single slot
        let single_game = make_game("SingleGame", vec![slot0.clone()]);
        let snap1 = create_backup_archive(
            &backups,
            &single_game,
            "Default",
            None,
            CompressionLevel::Fastest,
            false,
            false,
            false,
            "op-s1",
            &cancel,
            |_| {},
        )
        .unwrap();

        // Modify live file to prove sandbox doesn't touch it
        fs::write(slot0.join("nested/main.sav"), b"live-modified").unwrap();

        let res1 = restore_to_sandbox(
            &backups,
            &single_game,
            Path::new(&snap1.zip_path),
            "op-sb1",
            &cancel,
            |_| {},
        )
        .unwrap();
        let expected_single = backups.join("_SandboxRestore").join("SingleGame");
        assert_eq!(PathBuf::from(&res1.sandbox_dir), expected_single);
        assert!(expected_single.join("nested/main.sav").exists());
        assert_eq!(
            fs::read(expected_single.join("nested/main.sav")).unwrap(),
            b"main"
        );
        assert!(!expected_single.join("slot_0").exists());
        assert_eq!(
            fs::read(slot0.join("nested/main.sav")).unwrap(),
            b"live-modified"
        );

        // Multi-slot
        let multi_game = make_game("MultiGame", vec![slot0.clone(), slot1.clone()]);
        let snap2 = create_backup_archive(
            &backups,
            &multi_game,
            "Default",
            None,
            CompressionLevel::Fastest,
            false,
            false,
            false,
            "op-s2",
            &cancel,
            |_| {},
        )
        .unwrap();
        let res2 = restore_to_sandbox(
            &backups,
            &multi_game,
            Path::new(&snap2.zip_path),
            "op-sb2",
            &cancel,
            |_| {},
        )
        .unwrap();
        let expected_multi = backups.join("_SandboxRestore").join("MultiGame");
        assert_eq!(PathBuf::from(&res2.sandbox_dir), expected_multi);
        assert!(expected_multi.join("Saves/nested/main.sav").exists());
        assert!(expected_multi.join("Configs/settings.ini").exists());
        assert!(!expected_multi.join("slot_0").exists());
    }

    #[test]
    fn rejects_crafted_zip_slip_archive_before_mutating_disk() {
        let tmp = TempDir::new().unwrap();
        let saves = tmp.path().join("saves");
        let backups = tmp.path().join("backups");
        fs::create_dir_all(&saves).unwrap();
        fs::write(saves.join("keep.sav"), b"safe").unwrap();

        let evil_zip = tmp.path().join("evil.zip");
        {
            let mut zw = ZipWriter::new(File::create(&evil_zip).unwrap());
            let meta = SnapshotMetadata {
                schema_version: 1,
                snapshot_id: "evil".into(),
                game_id: "game".into(),
                game_name: "Evil".into(),
                profile_name: "Default".into(),
                created_at_utc: Utc::now().to_rfc3339(),
                content_hash: "00".into(),
                file_count: 1,
                uncompressed_bytes: 4,
                note: None,
                is_pre_restore: false,
                slots: vec![SnapshotSlot {
                    index: 0,
                    original_path: saves.to_string_lossy().into_owned(),
                }],
            };
            zw.start_file(META_ENTRY_NAME, SimpleFileOptions::default())
                .unwrap();
            zw.write_all(&serde_json::to_vec(&meta).unwrap()).unwrap();
            zw.start_file("slots/0/../../evil.txt", SimpleFileOptions::default())
                .unwrap();
            zw.write_all(b"pwn").unwrap();
            zw.finish().unwrap();
        }

        let game = make_game("Evil", vec![saves.clone()]);
        let cancel = AtomicBool::new(false);
        let res = restore_snapshot(
            &backups,
            &game,
            &evil_zip,
            CompressionLevel::Fastest,
            false,
            "op-evil",
            &cancel,
            |_| {},
        );
        assert!(matches!(res, Err(AppError::Security(_))));
        assert_eq!(fs::read(saves.join("keep.sav")).unwrap(), b"safe");
        assert!(!tmp.path().join("evil.txt").exists());
    }
}
