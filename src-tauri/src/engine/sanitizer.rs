use std::path::{Path, PathBuf};

use chrono::{DateTime, Local};

const WINDOWS_RESERVED_NAMES: &[&str] = &[
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

fn is_invalid_filename_char(c: char) -> bool {
    matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') || (c as u32) < 0x20
}

fn is_reserved_windows_name(name: &str) -> bool {
    let stem = name.split('.').next().unwrap_or(name).trim_end();
    let upper = stem.to_ascii_uppercase();
    WINDOWS_RESERVED_NAMES.contains(&upper.as_str())
}

/// Sanitize a game, profile, or slot leaf name to be strictly safe on Windows, Linux, and macOS.
pub fn sanitize_name(raw: &str) -> String {
    let replaced: String = raw
        .chars()
        .map(|c| if is_invalid_filename_char(c) { '_' } else { c })
        .collect();

    // Collapse repeated underscores and repeated whitespace.
    let mut collapsed = String::with_capacity(replaced.len());
    let mut prev_ws = false;
    let mut prev_us = false;
    for c in replaced.chars() {
        if c.is_whitespace() {
            if !prev_ws {
                collapsed.push(' ');
            }
            prev_ws = true;
            prev_us = false;
        } else if c == '_' {
            if !prev_us {
                collapsed.push('_');
            }
            prev_us = true;
            prev_ws = false;
        } else {
            collapsed.push(c);
            prev_ws = false;
            prev_us = false;
        }
    }

    let trimmed = collapsed.trim().trim_end_matches(['.', ' ']).to_string();
    if trimmed.is_empty() {
        return "unnamed".to_string();
    }

    if is_reserved_windows_name(&trimmed) {
        format!("_{trimmed}")
    } else {
        trimmed
    }
}

/// Returns `<backup_root>/<sanitized_game_name>/<sanitized_profile_name>`.
pub fn snapshot_dir(backup_root: &Path, game_name: &str, profile_name: &str) -> PathBuf {
    backup_root
        .join(sanitize_name(game_name))
        .join(sanitize_name(profile_name))
}

/// Returns `<backup_root>/_SandboxRestore/<sanitized_game_name>`.
pub fn sandbox_game_dir(backup_root: &Path, game_name: &str) -> PathBuf {
    backup_root
        .join("_SandboxRestore")
        .join(sanitize_name(game_name))
}

/// Returns `(snapshot_id, zip_path)` using `%Y-%m-%d_%H-%M-%S` local timestamp with collision suffixes.
pub fn next_snapshot_path(
    dir: &Path,
    local_now: DateTime<Local>,
    is_pre_restore: bool,
) -> (String, PathBuf) {
    let base_ts = local_now.format("%Y-%m-%d_%H-%M-%S").to_string();
    let suffix = if is_pre_restore { "_pre-restore" } else { "" };

    let first_id = format!("{base_ts}{suffix}");
    let first_path = dir.join(format!("{first_id}.zip"));
    if !first_path.exists() {
        return (first_id, first_path);
    }

    let mut counter = 2usize;
    loop {
        let candidate_id = format!("{base_ts}{suffix}_{counter}");
        let candidate_path = dir.join(format!("{candidate_id}.zip"));
        if !candidate_path.exists() {
            return (candidate_id, candidate_path);
        }
        counter += 1;
    }
}

/// Returns a readable leaf folder name for multi-slot sandbox extraction.
pub fn slot_leaf_name(original_path: &str, slot_index: usize) -> String {
    let trimmed = original_path.trim_end_matches(['/', '\\']);
    let leaf = trimmed
        .rsplit(['/', '\\'])
        .next()
        .filter(|s| !s.is_empty())
        .map(sanitize_name)
        .unwrap_or_else(|| format!("slot_{slot_index}"));
    if leaf == "unnamed" {
        format!("slot_{slot_index}")
    } else {
        leaf
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;
    use std::fs;
    use tempfile::TempDir;

    #[test]
    fn sanitizes_invalid_chars_and_trailing_dots() {
        assert_eq!(sanitize_name("Baldur's Gate: 3? *Deluxe*... "), "Baldur's Gate_ 3_ _Deluxe_");
        assert_eq!(sanitize_name("   ...  "), "unnamed");
        assert_eq!(sanitize_name("a<>:\"/\\|?*b"), "a_b");
        assert_eq!(sanitize_name("hello\x01\x1fworld"), "hello_world");
    }

    #[test]
    fn protects_windows_reserved_device_names() {
        assert_eq!(sanitize_name("CON"), "_CON");
        assert_eq!(sanitize_name("con"), "_con");
        assert_eq!(sanitize_name("nul.txt"), "_nul.txt");
        assert_eq!(sanitize_name("LPT1"), "_LPT1");
        assert_eq!(sanitize_name("COM9.save"), "_COM9.save");
        assert_eq!(sanitize_name("PRN"), "_PRN");
        assert_eq!(sanitize_name("AUX"), "_AUX");
    }

    #[test]
    fn generates_collision_free_snapshot_paths() {
        let dir = TempDir::new().unwrap();
        let dt = Local.with_ymd_and_hms(2026, 12, 6, 20, 37, 14).unwrap();

        let (id1, p1) = next_snapshot_path(dir.path(), dt, false);
        assert_eq!(id1, "2026-12-06_20-37-14");
        fs::write(&p1, b"zip").unwrap();

        let (id2, p2) = next_snapshot_path(dir.path(), dt, false);
        assert_eq!(id2, "2026-12-06_20-37-14_2");
        fs::write(&p2, b"zip").unwrap();

        let (id3, _p3) = next_snapshot_path(dir.path(), dt, false);
        assert_eq!(id3, "2026-12-06_20-37-14_3");

        let (pre_id, pre_path) = next_snapshot_path(dir.path(), dt, true);
        assert_eq!(pre_id, "2026-12-06_20-37-14_pre-restore");
        fs::write(&pre_path, b"zip").unwrap();

        let (pre_id2, _) = next_snapshot_path(dir.path(), dt, true);
        assert_eq!(pre_id2, "2026-12-06_20-37-14_pre-restore_2");
    }
}
