use std::fs::{self, File};
use std::io::{BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::SystemTime;

use chrono::{DateTime, Datelike, Local, Timelike, Utc};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, DateTime as ZipDateTime, ZipArchive, ZipWriter};

use crate::engine::hasher::{compute_content_hash, enumerate_save_files};
use crate::engine::locks::check_locks;
use crate::engine::sanitizer::{next_snapshot_path, snapshot_dir};
use crate::error::{AppError, AppResult};
use crate::models::{
    BackupPrecheckResult, CompressionLevel, GameEntry, PrecheckStatus, ProgressEvent,
    SnapshotInfo, SnapshotMetadata, SnapshotSlot,
};

pub const META_ENTRY_NAME: &str = "__sbm_meta.json";
const COPY_BUFFER_SIZE: usize = 64 * 1024;

fn zip_options(compression: CompressionLevel, mtime: ZipDateTime) -> SimpleFileOptions {
    let base = SimpleFileOptions::default().last_modified_time(mtime);
    match compression {
        CompressionLevel::Fastest => base
            .compression_method(CompressionMethod::Deflated)
            .compression_level(Some(1)),
        CompressionLevel::Optimal => base
            .compression_method(CompressionMethod::Deflated)
            .compression_level(Some(6)),
        CompressionLevel::NoCompression => base.compression_method(CompressionMethod::Stored),
    }
}

/// Converts a filesystem `SystemTime` into a valid DOS `zip::DateTime`, clamping strictly
/// to `1980-01-01 00:00:00` .. `2107-12-31 23:59:58`.
pub fn clamped_zip_datetime(time: Option<SystemTime>) -> ZipDateTime {
    let dt: DateTime<Utc> = time.map(DateTime::<Utc>::from).unwrap_or_else(Utc::now);
    let year = dt.year();
    if year < 1980 {
        return ZipDateTime::from_date_and_time(1980, 1, 1, 0, 0, 0).unwrap_or_default();
    }
    if year > 2107 {
        return ZipDateTime::from_date_and_time(2107, 12, 31, 23, 59, 58).unwrap_or_default();
    }
    let second = (dt.second().min(59) / 2) * 2;
    ZipDateTime::from_date_and_time(
        year as u16,
        dt.month() as u8,
        dt.day() as u8,
        dt.hour() as u8,
        dt.minute() as u8,
        second as u8,
    )
    .unwrap_or_default()
}

pub fn read_metadata_from_zip(zip_path: &Path) -> AppResult<SnapshotMetadata> {
    let file = File::open(zip_path)?;
    let mut archive =
        ZipArchive::new(BufReader::new(file)).map_err(|e| AppError::Other(e.to_string()))?;
    let mut entry = archive
        .by_name(META_ENTRY_NAME)
        .map_err(|e| AppError::Other(format!("Missing {META_ENTRY_NAME}: {e}")))?;
    let mut json = String::new();
    entry.read_to_string(&mut json)?;
    let meta: SnapshotMetadata = serde_json::from_str(&json)?;
    Ok(meta)
}

pub fn list_snapshots(
    backup_root: &Path,
    game_name: &str,
    profile_name: &str,
) -> AppResult<Vec<SnapshotInfo>> {
    let dir = snapshot_dir(backup_root, game_name, profile_name);
    if !dir.exists() {
        return Ok(Vec::new());
    }

    let mut snapshots = Vec::new();
    for entry in fs::read_dir(&dir)? {
        let entry = match entry {
            Ok(e) => e,
            Err(_) => continue,
        };
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let is_zip = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.eq_ignore_ascii_case("zip"))
            .unwrap_or(false);
        if !is_zip {
            continue;
        }
        let compressed_bytes = match entry.metadata() {
            Ok(m) => m.len(),
            Err(_) => continue,
        };
        if let Ok(metadata) = read_metadata_from_zip(&path) {
            snapshots.push(SnapshotInfo {
                zip_path: path.to_string_lossy().into_owned(),
                compressed_bytes,
                metadata,
            });
        }
    }

    snapshots.sort_by(|a, b| b.metadata.created_at_utc.cmp(&a.metadata.created_at_utc));
    Ok(snapshots)
}

pub fn precheck_backup(
    backup_root: &Path,
    game: &GameEntry,
    profile_name: &str,
    check_processes: bool,
) -> AppResult<BackupPrecheckResult> {
    let save_paths: Vec<PathBuf> = game.save_paths.iter().map(PathBuf::from).collect();
    let lock_report = check_locks(&game.process_names, &save_paths, check_processes, false);
    if lock_report.is_locked() {
        return Ok(BackupPrecheckResult {
            status: PrecheckStatus::Locked,
            content_hash: None,
            latest_snapshot_id: None,
            lock_report: Some(lock_report),
        });
    }

    let Some((live_hash, _file_count, _total_bytes)) = compute_content_hash(&save_paths)? else {
        return Ok(BackupPrecheckResult {
            status: PrecheckStatus::NoSaveFiles,
            content_hash: None,
            latest_snapshot_id: None,
            lock_report: None,
        });
    };

    let existing = list_snapshots(backup_root, &game.name, profile_name)?;
    if let Some(latest) = existing.first() {
        if latest.metadata.content_hash == live_hash {
            return Ok(BackupPrecheckResult {
                status: PrecheckStatus::DuplicateDetected,
                content_hash: Some(live_hash),
                latest_snapshot_id: Some(latest.metadata.snapshot_id.clone()),
                lock_report: None,
            });
        }
        return Ok(BackupPrecheckResult {
            status: PrecheckStatus::Ready,
            content_hash: Some(live_hash),
            latest_snapshot_id: Some(latest.metadata.snapshot_id.clone()),
            lock_report: None,
        });
    }

    Ok(BackupPrecheckResult {
        status: PrecheckStatus::Ready,
        content_hash: Some(live_hash),
        latest_snapshot_id: None,
        lock_report: None,
    })
}

#[allow(clippy::too_many_arguments)]
pub fn create_backup_archive<F>(
    backup_root: &Path,
    game: &GameEntry,
    profile_name: &str,
    note: Option<String>,
    compression: CompressionLevel,
    is_pre_restore: bool,
    force_duplicate: bool,
    check_processes: bool,
    operation_id: &str,
    cancel_flag: &AtomicBool,
    mut on_progress: F,
) -> AppResult<SnapshotInfo>
where
    F: FnMut(ProgressEvent),
{
    let save_paths: Vec<PathBuf> = game.save_paths.iter().map(PathBuf::from).collect();

    if !is_pre_restore {
        let lock_report = check_locks(&game.process_names, &save_paths, check_processes, false);
        if lock_report.is_locked() {
            return Err(AppError::Locked {
                message: "Game is running or save files are locked.".into(),
                report: lock_report,
            });
        }
    }

    let Some((content_hash, total_files, total_bytes)) = compute_content_hash(&save_paths)? else {
        return Err(AppError::NoSaveFiles(
            "No save files found at the configured save paths.".into(),
        ));
    };

    if !is_pre_restore && !force_duplicate {
        let existing = list_snapshots(backup_root, &game.name, profile_name)?;
        if let Some(latest) = existing.first() {
            if latest.metadata.content_hash == content_hash {
                return Err(AppError::DuplicateBackup(
                    "Save files have not changed since the latest snapshot.".into(),
                ));
            }
        }
    }

    let entries = enumerate_save_files(&save_paths)?;
    let target_dir = snapshot_dir(backup_root, &game.name, profile_name);
    fs::create_dir_all(&target_dir)?;

    let local_now = Local::now();
    let created_at_utc = local_now.with_timezone(&Utc).to_rfc3339();
    let (snapshot_id, final_zip_path) = next_snapshot_path(&target_dir, local_now, is_pre_restore);
    let tmp_path = final_zip_path.with_file_name(format!(
        "{}.tmp",
        final_zip_path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("snapshot.zip")
    ));

    let metadata = SnapshotMetadata {
        schema_version: 1,
        snapshot_id,
        game_id: game.id.clone(),
        game_name: game.name.clone(),
        profile_name: profile_name.to_string(),
        created_at_utc,
        content_hash,
        file_count: total_files,
        uncompressed_bytes: total_bytes,
        note: note.and_then(|n| {
            let t = n.trim().to_string();
            if t.is_empty() {
                None
            } else {
                Some(t)
            }
        }),
        is_pre_restore,
        slots: game
            .save_paths
            .iter()
            .enumerate()
            .map(|(index, original_path)| SnapshotSlot {
                index,
                original_path: original_path.clone(),
            })
            .collect(),
    };

    let write_res: AppResult<()> = (|| {
        let tmp_file = File::create(&tmp_path)?;
        let mut zip = ZipWriter::new(tmp_file);

        let meta_json = serde_json::to_vec_pretty(&metadata)?;
        let meta_opts = zip_options(
            compression,
            clamped_zip_datetime(Some(SystemTime::now())),
        );
        zip.start_file(META_ENTRY_NAME, meta_opts)
            .map_err(|e| AppError::Other(e.to_string()))?;
        zip.write_all(&meta_json)?;

        let mut processed_bytes = 0u64;
        let mut buf = vec![0u8; COPY_BUFFER_SIZE];

        for (idx, entry) in entries.iter().enumerate() {
            if cancel_flag.load(Ordering::Relaxed) {
                return Err(AppError::Cancelled("Backup cancelled by user.".into()));
            }

            let mtime = fs::metadata(&entry.full_path)
                .ok()
                .and_then(|m| m.modified().ok());
            let entry_name = format!("slots/{}/{}", entry.slot_index, entry.rel_path);
            let opts = zip_options(compression, clamped_zip_datetime(mtime));
            zip.start_file(entry_name, opts)
                .map_err(|e| AppError::Other(e.to_string()))?;

            let mut reader = BufReader::with_capacity(COPY_BUFFER_SIZE, File::open(&entry.full_path)?);
            loop {
                if cancel_flag.load(Ordering::Relaxed) {
                    return Err(AppError::Cancelled("Backup cancelled by user.".into()));
                }
                let read = reader.read(&mut buf)?;
                if read == 0 {
                    break;
                }
                zip.write_all(&buf[..read])?;
                processed_bytes = processed_bytes.saturating_add(read as u64);
            }

            on_progress(ProgressEvent {
                operation_id: operation_id.to_string(),
                processed_files: idx + 1,
                total_files,
                processed_bytes,
                total_bytes,
                current_file: entry.rel_path.clone(),
            });
        }

        let finished_file = zip
            .finish()
            .map_err(|e| AppError::Other(e.to_string()))?;
        finished_file.sync_all()?;
        Ok(())
    })();

    if let Err(err) = write_res {
        let _ = fs::remove_file(&tmp_path);
        return Err(err);
    }

    if let Err(err) = fs::rename(&tmp_path, &final_zip_path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(err.into());
    }

    let compressed_bytes = fs::metadata(&final_zip_path)?.len();
    Ok(SnapshotInfo {
        zip_path: final_zip_path.to_string_lossy().into_owned(),
        compressed_bytes,
        metadata,
    })
}

fn validate_snapshot_in_root(backup_root: &Path, zip_path: &Path) -> AppResult<PathBuf> {
    let is_zip = zip_path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.eq_ignore_ascii_case("zip"))
        .unwrap_or(false);
    if !is_zip {
        return Err(AppError::InvalidInput(
            "Only .zip snapshot archives are supported.".into(),
        ));
    }
    if !zip_path.exists() {
        return Err(AppError::NotFound(format!(
            "Snapshot '{}' not found.",
            zip_path.display()
        )));
    }
    let canon_root = fs::canonicalize(backup_root)?;
    let canon_target = fs::canonicalize(zip_path)?;
    if !canon_target.starts_with(&canon_root) {
        return Err(AppError::Security(
            "Refusing to modify snapshot outside the configured backup root.".into(),
        ));
    }
    Ok(canon_target)
}

pub fn update_snapshot_note(
    backup_root: &Path,
    zip_path: &Path,
    note: Option<String>,
) -> AppResult<SnapshotInfo> {
    let safe_path = validate_snapshot_in_root(backup_root, zip_path)?;
    let zip_path = safe_path.as_path();

    let src_file = File::open(zip_path)?;
    let mut archive =
        ZipArchive::new(BufReader::new(src_file)).map_err(|e| AppError::Other(e.to_string()))?;

    let mut metadata: SnapshotMetadata = {
        let mut entry = archive
            .by_name(META_ENTRY_NAME)
            .map_err(|e| AppError::Other(format!("Missing {META_ENTRY_NAME}: {e}")))?;
        let mut raw = String::new();
        entry.read_to_string(&mut raw)?;
        serde_json::from_str(&raw)?
    };
    metadata.note = note.and_then(|n| {
        let t = n.trim().to_string();
        if t.is_empty() {
            None
        } else {
            Some(t)
        }
    });

    let tmp_path = zip_path.with_file_name(format!(
        "{}.tmp",
        zip_path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("snapshot.zip")
    ));

    let write_res: AppResult<()> = (|| {
        let out_file = File::create(&tmp_path)?;
        let mut writer = ZipWriter::new(out_file);

        let meta_bytes = serde_json::to_vec_pretty(&metadata)?;
        let meta_opts = SimpleFileOptions::default()
            .compression_method(CompressionMethod::Deflated)
            .compression_level(Some(1))
            .last_modified_time(clamped_zip_datetime(Some(SystemTime::now())));
        writer
            .start_file(META_ENTRY_NAME, meta_opts)
            .map_err(|e| AppError::Other(e.to_string()))?;
        writer.write_all(&meta_bytes)?;

        for i in 0..archive.len() {
            let entry = archive
                .by_index_raw(i)
                .map_err(|e| AppError::Other(e.to_string()))?;
            if entry.name() == META_ENTRY_NAME {
                continue;
            }
            writer
                .raw_copy_file(entry)
                .map_err(|e| AppError::Other(e.to_string()))?;
        }

        let finished = writer
            .finish()
            .map_err(|e| AppError::Other(e.to_string()))?;
        finished.sync_all()?;
        Ok(())
    })();

    if let Err(err) = write_res {
        let _ = fs::remove_file(&tmp_path);
        return Err(err);
    }

    drop(archive);

    if let Err(err) = fs::rename(&tmp_path, zip_path) {
        #[cfg(windows)]
        {
            if zip_path.exists() {
                let _ = fs::remove_file(zip_path);
                if let Err(retry_err) = fs::rename(&tmp_path, zip_path) {
                    let _ = fs::remove_file(&tmp_path);
                    return Err(retry_err.into());
                }
                let compressed_bytes = fs::metadata(zip_path)?.len();
                return Ok(SnapshotInfo {
                    zip_path: zip_path.to_string_lossy().into_owned(),
                    compressed_bytes,
                    metadata,
                });
            }
        }
        let _ = fs::remove_file(&tmp_path);
        return Err(err.into());
    }

    let compressed_bytes = fs::metadata(zip_path)?.len();
    Ok(SnapshotInfo {
        zip_path: zip_path.to_string_lossy().into_owned(),
        compressed_bytes,
        metadata,
    })
}

pub fn delete_snapshot(backup_root: &Path, zip_path: &Path) -> AppResult<()> {
    let canon_target = validate_snapshot_in_root(backup_root, zip_path)?;
    fs::remove_file(canon_target)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;
    use tempfile::TempDir;

    fn make_game(save_dir: &Path) -> GameEntry {
        GameEntry {
            id: "test-game".into(),
            name: "Test Game".into(),
            save_paths: vec![save_dir.to_string_lossy().into_owned()],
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
    fn clamped_dos_timestamps_stay_in_bounds() {
        let old = Utc.with_ymd_and_hms(1970, 1, 1, 0, 0, 0).unwrap();
        let clamped_old = clamped_zip_datetime(Some(SystemTime::from(old)));
        assert_eq!(clamped_old.year(), 1980);
        assert_eq!(clamped_old.month(), 1);
        assert_eq!(clamped_old.day(), 1);

        let future = Utc.with_ymd_and_hms(2200, 6, 15, 12, 0, 0).unwrap();
        let clamped_future = clamped_zip_datetime(Some(SystemTime::from(future)));
        assert_eq!(clamped_future.year(), 2107);
    }

    #[test]
    fn backup_precheck_note_update_and_delete_round_trip() {
        let tmp = TempDir::new().unwrap();
        let saves = tmp.path().join("saves");
        let backups = tmp.path().join("backups");
        fs::create_dir_all(&saves).unwrap();
        fs::write(saves.join("slot1.sav"), b"save-data-v1").unwrap();

        let game = make_game(&saves);
        let cancel = AtomicBool::new(false);
        let mut progress_count = 0usize;

        let check1 = precheck_backup(&backups, &game, "Default", false).unwrap();
        assert_eq!(check1.status, PrecheckStatus::Ready);

        let snap = create_backup_archive(
            &backups,
            &game,
            "Default",
            Some("Initial".into()),
            CompressionLevel::Fastest,
            false,
            false,
            false,
            "op-1",
            &cancel,
            |_| progress_count += 1,
        )
        .unwrap();
        assert_eq!(progress_count, 1);
        assert!(Path::new(&snap.zip_path).exists());
        assert_eq!(snap.metadata.note.as_deref(), Some("Initial"));

        // Duplicate detection
        let check2 = precheck_backup(&backups, &game, "Default", false).unwrap();
        assert_eq!(check2.status, PrecheckStatus::DuplicateDetected);
        assert_eq!(
            check2.latest_snapshot_id.as_deref(),
            Some(snap.metadata.snapshot_id.as_str())
        );

        // Update note atomically
        let updated = update_snapshot_note(&backups, Path::new(&snap.zip_path), Some("Boss fight".into())).unwrap();
        assert_eq!(updated.metadata.note.as_deref(), Some("Boss fight"));

        let listed = list_snapshots(&backups, &game.name, "Default").unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].metadata.note.as_deref(), Some("Boss fight"));

        // Security: refuse delete outside backup root
        let outside = tmp.path().join("outside.zip");
        fs::write(&outside, b"x").unwrap();
        assert!(delete_snapshot(&backups, &outside).is_err());

        // Delete valid snapshot
        delete_snapshot(&backups, Path::new(&snap.zip_path)).unwrap();
        assert!(list_snapshots(&backups, &game.name, "Default")
            .unwrap()
            .is_empty());
    }

    #[test]
    fn cancelled_backup_cleans_up_tmp_file() {
        let tmp = TempDir::new().unwrap();
        let saves = tmp.path().join("saves");
        let backups = tmp.path().join("backups");
        fs::create_dir_all(&saves).unwrap();
        fs::write(saves.join("a.sav"), b"data").unwrap();

        let game = make_game(&saves);
        let cancel = AtomicBool::new(true);

        let err = create_backup_archive(
            &backups,
            &game,
            "Default",
            None,
            CompressionLevel::Fastest,
            false,
            false,
            false,
            "op-cancel",
            &cancel,
            |_| {},
        );
        assert!(matches!(err, Err(AppError::Cancelled(_))));

        let dir = snapshot_dir(&backups, &game.name, "Default");
        if dir.exists() {
            for e in fs::read_dir(dir).unwrap().flatten() {
                assert!(!e.file_name().to_string_lossy().ends_with(".tmp"));
            }
        }
    }
}
