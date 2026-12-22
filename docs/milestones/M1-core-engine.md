# Milestone M1 — Rust Core Engine (Sanitizer, SHA-256, Locks, Backup & Restore)

- **Branch:** `milestone/m1-core-engine`
- **Execution Mode:** **Parallelizable with M2 & M3** (after M0 is merged). Internal modules (`sanitizer`, `hasher`, `locks`) are independent and can be built in parallel before `archive` & `restore`.
- **Prerequisites:** M0 merged. Read `GEMINI.md`, `baseline.md` (§5), and `src-tauri/src/models.rs`.

---

## 1. Objective

Implement the complete, battle-tested Rust Save Engine with 100% v0.9.0 ZIP archive compatibility, cross-platform process & file-lock safety, atomic writes, streaming SHA-256 deduplication, Zip-Slip protection, automatic `pre-restore` snapshots, and 1:1 Sandbox Test Restore.

---

## 2. Exact File Structure & Crates

### Additional Crates (`src-tauri/Cargo.toml`)
- `zip` (`2`, features: `["deflate", "time"]`)
- `walkdir` (`2`)
- `sha2` (`0.10`)
- `hex` (`0.4`)
- `filetime` (`0.2`)
- `sysinfo` (`0.33`)

### New / Updated Files
```text
src-tauri/src/
├── engine/
│   ├── mod.rs
│   ├── sanitizer.rs      # Cross-platform + Windows-strict path & filename sanitization
│   ├── hasher.rs         # Deterministic streaming SHA-256 content hasher
│   ├── locks.rs          # Cross-platform sysinfo process check + OS file-lock probe
│   ├── archive.rs        # Atomic ZIP creation, precheck, listing, note edit, deletion
│   ├── restore.rs        # Live clean-replace restore (with pre-restore + Zip-Slip) & Sandbox restore
│   └── cancel.rs         # OperationRegistry (HashMap<String, Arc<AtomicBool>>) for live cancellation
└── commands/
    └── backup.rs         # Replace M0 stubs with real engine calls
```

---

## 3. Detailed Module Specifications

### 3.1 `engine/sanitizer.rs`
- `sanitize_name(raw: &str) -> String`:
  - Replace invalid Windows/POSIX filename chars (`< > : " / \ | ? *` and control chars `< 0x20`) with `_`.
  - Trim leading/trailing whitespace and trailing dots (`.`).
  - Collapse repeated underscores/spaces cleanly; fallback to `"unnamed"` if empty.
  - Reject Windows reserved device names (case-insensitive, with or without extension): `CON`, `PRN`, `AUX`, `NUL`, `COM1`..`COM9`, `LPT1`..`LPT9` — prefix or suffix with `_` (e.g., `CON` → `_CON`, `nul.txt` → `_nul.txt`).
- `snapshot_dir(backup_root: &Path, game_name: &str, profile_name: &str) -> PathBuf`:
  - `<backup_root>/<sanitize_name(game_name)>/<sanitize_name(profile_name)>`
- `next_snapshot_path(dir: &Path, local_now: DateTime<Local>, is_pre_restore: bool) -> (String, PathBuf)`:
  - Timestamp format: `%Y-%m-%d_%H-%M-%S` (local time).
  - Normal: `<ts>.zip`; collision suffix: `<ts>_2.zip`, `<ts>_3.zip`, ...
  - Pre-restore: `<ts>_pre-restore.zip` (with `_2` collision handling if needed).
  - Return `(snapshot_id, final_zip_path)`.

### 3.2 `engine/hasher.rs`
- `compute_content_hash(save_paths: &[PathBuf]) -> Result<Option<(String, usize, u64)>, AppError>`:
  - Enumerate all regular files across all existing `save_paths` (skip non-existent slots; if a save path is a single file rather than a directory, handle it cleanly as slot file with its filename as relative path).
  - Normalize relative paths to forward slashes (`/`).
  - Sort deterministically by `(slot_index, normalized_relative_path)` using byte/ordinal order.
  - If total files == 0, return `Ok(None)`.
  - Stream into `Sha256::new()` per file:
    1. `slot_index` as little-endian `u32` (or UTF-8 decimal + `\0` delimiter — document clearly and keep consistent across backup & precheck).
    2. `normalized_relative_path.as_bytes()` + `\0`
    3. `file_byte_len` as little-endian `u64`
    4. Streaming file bytes via `BufReader` (64 KiB buffer).
  - Return `Ok(Some((hex::encode(digest), file_count, total_uncompressed_bytes)))`.

### 3.3 `engine/locks.rs`
- `check_locks(process_names: &[String], save_paths: &[PathBuf], check_processes: bool, require_write_access: bool) -> LockReport`:
  - **Process Check** (when `check_processes == true` and `!process_names.is_empty()`):
    - Normalize configured `process_names`: strip trailing `.exe` (case-insensitive), lowercase.
    - Refresh running processes via `sysinfo::System::new_with_specifics(RefreshKind::nothing().with_processes(ProcessRefreshKind::nothing()))`.
    - Compare each running process name (stripped of `.exe`, lowercased) against configured targets. Collect unique display names into `running_processes`.
  - **File-Lock Probe:**
    - Walk existing files under `save_paths`.
    - On **Windows (`#[cfg(windows)]`)**: use `std::os::windows::fs::OpenOptionsExt::share_mode`:
      - Backup (`require_write_access == false`): open read-only with `FILE_SHARE_READ | FILE_SHARE_WRITE` (`0x3`).
      - Live restore (`require_write_access == true`): open read+write with `share_mode(0)` (exclusive).
    - On **Unix (`#[cfg(unix)]`)**:
      - Backup: verify file is readable (`OpenOptions::new().read(true).open`).
      - Live restore: verify file is writable (`OpenOptions::new().read(true).write(true).open`).
    - Any file failing with `PermissionDenied` / OS sharing violation (`ERROR_SHARING_VIOLATION` = 32, `ERROR_LOCK_VIOLATION` = 33) is added to `locked_files`.

### 3.4 `engine/archive.rs`
- **ZIP Structure (100% v0.9.0 compatible):**
  - Root entry: `__sbm_meta.json` (UTF-8 pretty JSON of `SnapshotMetadata`).
  - File entries: `slots/<slot_index>/<normalized_relative_path>`.
  - Compression mapping:
    - `Fastest` → `CompressionMethod::Deflated` with `compression_level(Some(1))`
    - `Optimal` → `CompressionMethod::Deflated` with `compression_level(Some(6))`
    - `NoCompression` → `CompressionMethod::Stored`
  - **DOS Timestamp Clamping:** Clamp each file's `mtime` to `1980-01-01 00:00:00` .. `2107-12-31 23:59:58` before writing `zip::DateTime`.
- **Atomic Write & Cancellation:**
  - Create `<final_path>.tmp`.
  - Emit `ProgressEvent` per file via callback/Tauri `Channel` (throttle or emit per file so UI stays smooth).
  - Check `cancel_flag.load(Ordering::Relaxed)` before each file and during large-file copy chunks (64 KiB).
  - On cancellation or error: close handle, `let _ = fs::remove_file(&tmp_path);`, return `AppError::Cancelled` / `AppError::Io`.
  - On success: `zip.finish()`, `file.sync_all()`, `fs::rename(&tmp_path, &final_path)`.
- **`precheck_backup`:**
  1. Run `check_locks(..., require_write_access: false)`. If non-empty → `PrecheckStatus::Locked`.
  2. Run `compute_content_hash`. If `None` → `PrecheckStatus::NoSaveFiles`.
  3. List existing snapshots for `(game, profile)`, sort newest-first by `createdAtUtc`.
  4. If latest snapshot's `contentHash == live_hash` → `PrecheckStatus::DuplicateDetected` with `latestSnapshotId`.
  5. Otherwise → `PrecheckStatus::Ready`.
- **`list_snapshots`:**
  - Scan `<backup_root>/<sanitized_game>/<sanitized_profile>/*.zip`.
  - Ignore `*.tmp` files. Read `__sbm_meta.json` from each valid archive (gracefully skip corrupt archives with a warning log, never crash the whole list).
  - Sort newest-first by `metadata.createdAtUtc`.
- **`update_snapshot_note(zip_path, note)`:**
  - Copy all existing entries (raw copy if supported or preserving compression/timestamps) to `<zip_path>.tmp`, replacing `__sbm_meta.json` with updated `note`, then atomically rename `<zip_path>.tmp` → `<zip_path>`.
- **`delete_snapshot(zip_path)`:**
  - Validate the path ends with `.zip` and is inside the configured `backupRootPath` before calling `fs::remove_file`.

### 3.5 `engine/restore.rs`
- **Shared Zip-Slip Guard:**
  - `safe_join(root: &Path, rel: &str) -> Result<PathBuf, AppError>`:
    - Reject any entry containing `..`, root dir (`/` or `\`), or Windows drive prefix (`C:`).
    - Construct `dest` by pushing only `Component::Normal` segments onto `root`.
    - Verify `dest.starts_with(root)`.
- **Live Clean-Replace Restore (`restore_snapshot`):**
  1. Run `check_locks(..., require_write_access: true)`. If non-empty → return `AppError::Locked(report)`.
  2. Open ZIP, parse `__sbm_meta.json`, validate **every** `slots/<idx>/<rel>` entry against `safe_join` *before* mutating anything on disk.
  3. Check if any live files exist in target `game.save_paths`. If yes, automatically create a `pre-restore` snapshot (`isPreRestore: true`, note: `Some("Automatic backup before restore")`).
  4. **Clean-replace per slot:**
     - Collect expected relative paths for `slot_index`.
     - Delete orphan files and empty orphan directories inside target `slot_root` that are not in the snapshot.
     - Extract all entries for `slot_index` (streaming with progress + cancellation check) and restore `LastWriteTime` via `filetime::set_file_mtime`.
- **Sandbox Test Restore (`restore_to_sandbox`):**
  - **No lock check, no pre-restore snapshot, never touches live saves.**
  - Validate ZIP + Zip-Slip identically to Live Restore.
  - **CRITICAL 1:1 Layout Rule (from `baseline.md` §5.5):**
    - Target root: `<backup_root>/_SandboxRestore/<sanitize_name(game.name)>/`.
    - **NEVER** nest under `<Profile>/<Timestamp>/slot_0/`.
    - Clear existing `<backup_root>/_SandboxRestore/<sanitized_game>/` first (clean-replace).
    - If snapshot has **1 slot**: extract `slots/0/<rel>` directly into `<sandbox_root>/<rel>` (1:1 mirror of the live save folder!).
    - If snapshot has **multiple slots**: extract `slots/<i>/<rel>` into `<sandbox_root>/<sanitize_name(slot_leaf_name)>/<rel>` (disambiguate duplicate leaf names with `_2`, `_3`).
    - Restore `LastWriteTime` via `filetime::set_file_mtime`.

---

## 4. Required Unit & Integration Tests (`tempfile::TempDir`)

1. `sanitizer`: reserved names (`CON`, `nul.txt`, `LPT1`), invalid chars, trailing dots/spaces, collision suffixing (`_2`, `_3`).
2. `hasher`: deterministic ordering, identical content → identical hash, 1-byte change → different hash, empty dir → `None`.
3. `archive`: backup creates valid `.zip` with `__sbm_meta.json` + `slots/0/...`, zero leftover `.tmp` files, DOS timestamp clamping (e.g. year 1970 clamped to 1980), `precheck_backup` detects duplicates, `update_snapshot_note` preserves files & updates note, cancellation deletes `.tmp`.
4. `restore` (Live): creates `pre-restore` snapshot when live saves exist, skips `pre-restore` when live folder is empty, deletes orphan files during clean-replace, restores `mtime`, rejects crafted Zip-Slip archive (`../../evil.txt`) before modifying disk.
5. `restore` (Sandbox): single-slot extracts 1:1 directly into `_SandboxRestore/<Game>/` (no `slot_0` or timestamp folder); multi-slot extracts into `_SandboxRestore/<Game>/<LeafName>/`; live save folder remains untouched.

---

## 5. Verification Gates (Definition of Done)

1. `cd src-tauri && cargo clippy --all-targets -- -D warnings` exits 0.
2. `cd src-tauri && cargo test` passes all M0 + M1 tests on the runner OS.
3. Update M1 checkboxes in `ROADMAP.md`.
