use std::collections::HashSet;
use std::fs::OpenOptions;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use sysinfo::{ProcessRefreshKind, RefreshKind, System};
use walkdir::WalkDir;

use crate::models::LockReport;

fn normalize_process_name(name: &str) -> String {
    let trimmed = name.trim();
    let lower = trimmed.to_ascii_lowercase();
    lower.strip_suffix(".exe").unwrap_or(&lower).to_string()
}

/// Checks for running game processes and locked save files across Windows, Linux, and macOS.
pub fn check_locks(
    process_names: &[String],
    save_paths: &[PathBuf],
    check_processes: bool,
    require_write_access: bool,
) -> LockReport {
    let mut report = LockReport::default();

    if check_processes && !process_names.is_empty() {
        let targets: HashSet<String> = process_names
            .iter()
            .map(|p| normalize_process_name(p))
            .filter(|p| !p.is_empty())
            .collect();

        if !targets.is_empty() {
            let system = System::new_with_specifics(
                RefreshKind::nothing().with_processes(ProcessRefreshKind::nothing()),
            );
            let mut seen = HashSet::new();
            for process in system.processes().values() {
                let raw = process.name().to_string_lossy().into_owned();
                let norm = normalize_process_name(&raw);
                if targets.contains(&norm) && seen.insert(norm) {
                    report.running_processes.push(raw);
                }
            }
            report.running_processes.sort();
        }
    }

    for slot in save_paths {
        if !slot.exists() {
            continue;
        }
        if slot.is_file() {
            if is_file_locked(slot, require_write_access) {
                report.locked_files.push(slot.to_string_lossy().into_owned());
            }
            continue;
        }
        for entry in WalkDir::new(slot).follow_links(false).into_iter().flatten() {
            if entry.file_type().is_file() && is_file_locked(entry.path(), require_write_access) {
                report
                    .locked_files
                    .push(entry.path().to_string_lossy().into_owned());
            }
        }
    }

    report.locked_files.sort();
    report
}

fn is_file_locked(path: &Path, require_write_access: bool) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        const FILE_SHARE_READ: u32 = 0x1;
        const FILE_SHARE_WRITE: u32 = 0x2;
        const ERROR_SHARING_VIOLATION: i32 = 32;
        const ERROR_LOCK_VIOLATION: i32 = 33;

        let mut opts = OpenOptions::new();
        if require_write_access {
            opts.read(true).write(true).share_mode(0);
        } else {
            opts.read(true)
                .share_mode(FILE_SHARE_READ | FILE_SHARE_WRITE);
        }
        match opts.open(path) {
            Ok(_) => false,
            Err(err) => {
                err.kind() == ErrorKind::PermissionDenied
                    || matches!(
                        err.raw_os_error(),
                        Some(ERROR_SHARING_VIOLATION | ERROR_LOCK_VIOLATION)
                    )
            }
        }
    }

    #[cfg(unix)]
    {
        let mut opts = OpenOptions::new();
        if require_write_access {
            opts.read(true).write(true);
        } else {
            opts.read(true);
        }
        match opts.open(path) {
            Ok(_) => false,
            Err(err) => err.kind() == ErrorKind::PermissionDenied,
        }
    }
}
