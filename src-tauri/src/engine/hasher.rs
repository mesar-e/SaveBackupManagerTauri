use std::fs::{self, File};
use std::io::{BufReader, Read};
use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};
use walkdir::WalkDir;

use crate::error::AppResult;

const HASH_BUFFER_SIZE: usize = 64 * 1024;

#[derive(Debug, Clone)]
pub struct SaveFileEntry {
    pub slot_index: usize,
    pub full_path: PathBuf,
    pub rel_path: String,
    pub size: u64,
}

/// Enumerate all regular files across existing `save_paths`, sorted deterministically by
/// `(slot_index, normalized_relative_path)` in ordinal byte order.
pub fn enumerate_save_files(save_paths: &[PathBuf]) -> AppResult<Vec<SaveFileEntry>> {
    let mut entries = Vec::new();

    for (slot_index, slot_path) in save_paths.iter().enumerate() {
        if !slot_path.exists() {
            continue;
        }
        if slot_path.is_file() {
            let meta = fs::metadata(slot_path)?;
            let rel_path = slot_path
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_else(|| "file".to_string());
            entries.push(SaveFileEntry {
                slot_index,
                full_path: slot_path.clone(),
                rel_path,
                size: meta.len(),
            });
            continue;
        }

        for entry in WalkDir::new(slot_path).follow_links(false) {
            let entry = entry.map_err(|e| {
                std::io::Error::other(format!("Failed scanning '{}': {e}", slot_path.display()))
            })?;
            if !entry.file_type().is_file() {
                continue;
            }
            let full_path = entry.into_path();
            let rel = full_path
                .strip_prefix(slot_path)
                .map_err(|e| std::io::Error::other(e.to_string()))?;
            let rel_path = normalize_rel_path(rel);
            let size = fs::metadata(&full_path)?.len();
            entries.push(SaveFileEntry {
                slot_index,
                full_path,
                rel_path,
                size,
            });
        }
    }

    entries.sort_by(|a, b| {
        a.slot_index
            .cmp(&b.slot_index)
            .then_with(|| a.rel_path.as_bytes().cmp(b.rel_path.as_bytes()))
    });

    Ok(entries)
}

pub fn normalize_rel_path(path: &Path) -> String {
    path.components()
        .filter_map(|c| match c {
            std::path::Component::Normal(s) => Some(s.to_string_lossy().into_owned()),
            _ => None,
        })
        .collect::<Vec<_>>()
        .join("/")
}

/// Computes deterministic streaming SHA-256 hash over `(slot_index, normalized_relative_path, size, bytes)`.
/// Returns `Ok(None)` when no regular files exist across the provided slots.
pub fn compute_content_hash(save_paths: &[PathBuf]) -> AppResult<Option<(String, usize, u64)>> {
    let entries = enumerate_save_files(save_paths)?;
    if entries.is_empty() {
        return Ok(None);
    }

    let mut hasher = Sha256::new();
    let mut total_bytes: u64 = 0;
    let mut buf = vec![0u8; HASH_BUFFER_SIZE];

    for entry in &entries {
        hasher.update((entry.slot_index as u32).to_le_bytes());
        hasher.update(entry.rel_path.as_bytes());
        hasher.update([0u8]);
        hasher.update(entry.size.to_le_bytes());

        let file = File::open(&entry.full_path)?;
        let mut reader = BufReader::with_capacity(HASH_BUFFER_SIZE, file);
        loop {
            let read = reader.read(&mut buf)?;
            if read == 0 {
                break;
            }
            hasher.update(&buf[..read]);
        }
        total_bytes = total_bytes.saturating_add(entry.size);
    }

    let digest = hasher.finalize();
    Ok(Some((hex::encode(digest), entries.len(), total_bytes)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn empty_dir_returns_none() {
        let dir = TempDir::new().unwrap();
        let res = compute_content_hash(&[dir.path().to_path_buf()]).unwrap();
        assert!(res.is_none());
    }

    #[test]
    fn deterministic_hash_and_single_byte_sensitivity() {
        let dir1 = TempDir::new().unwrap();
        let dir2 = TempDir::new().unwrap();

        fs::create_dir_all(dir1.path().join("sub")).unwrap();
        fs::create_dir_all(dir2.path().join("sub")).unwrap();

        fs::write(dir1.path().join("b.sav"), b"hello").unwrap();
        fs::write(dir1.path().join("sub/a.sav"), b"world").unwrap();

        // Create in opposite order in dir2
        fs::write(dir2.path().join("sub/a.sav"), b"world").unwrap();
        fs::write(dir2.path().join("b.sav"), b"hello").unwrap();

        let (h1, c1, b1) = compute_content_hash(&[dir1.path().to_path_buf()])
            .unwrap()
            .unwrap();
        let (h2, c2, b2) = compute_content_hash(&[dir2.path().to_path_buf()])
            .unwrap()
            .unwrap();

        assert_eq!(h1, h2);
        assert_eq!(c1, 2);
        assert_eq!(c2, 2);
        assert_eq!(b1, 10);
        assert_eq!(b2, 10);

        // Mutate 1 byte
        fs::write(dir2.path().join("b.sav"), b"hellO").unwrap();
        let (h3, _, _) = compute_content_hash(&[dir2.path().to_path_buf()])
            .unwrap()
            .unwrap();
        assert_ne!(h1, h3);
    }

    #[test]
    fn handles_single_file_slot() {
        let dir = TempDir::new().unwrap();
        let file = dir.path().join("save01.dat");
        fs::write(&file, b"payload").unwrap();

        let (_, count, bytes) = compute_content_hash(&[file]).unwrap().unwrap();
        assert_eq!(count, 1);
        assert_eq!(bytes, 7);
    }
}
