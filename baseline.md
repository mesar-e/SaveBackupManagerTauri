# SaveBackupManager — Baseline Architecture & Product Spec (v0.9.0)

> **Purpose:** Complete engineering and UX baseline distilled from the `.NET 10 / Avalonia` v0.9.0 implementation (`d:\Dev\C#\SaveBackupManager`) to serve as the stepping stone for a fresh **Tauri (Rust + Web)** implementation.

---

## 1. Core Product Vision

A fast, minimalist Windows desktop utility for safely backing up, organizing, and restoring PC game save files:
- **Zero-friction auto-detection** via the community Ludusavi/PCGamingWiki manifest (15,000+ PC games), filtered to games actually present on disk.
- **First-class manual control** so users can add custom games, override or add multiple save paths (Steam/GOG/Epic/Game Pass/modded), and never lose custom paths on manifest updates.
- **Profile-isolated ZIP snapshots** (`<BackupRoot>/<Game>/<Profile>/<Timestamp>.zip`) with atomic writes, SHA-256 deduplication prompts, running-game/file-lock protection, automatic `pre-restore` snapshots, clean-replace restore, and a safe **Sandbox Test Restore**.

---

## 2. Layered Architecture (Engine vs. UI)

Keep the **Save Engine** completely decoupled from the **UI Shell**:
- **Engine Layer** (`SaveBackupManager.Core` in .NET → **Rust backend** in Tauri):
  - All filesystem I/O, ZIP creation/extraction, SHA-256 hashing, manifest parsing, path resolution, process/file-lock checks, and HTTP cover/manifest fetching.
  - Exposes clean async commands/APIs with cancellation and progress reporting (`ProcessedFiles`, `TotalFiles`, `ProcessedBytes`, `TotalBytes`, `CurrentFile`).
- **UI Layer** (`SaveBackupManager.UI` in Avalonia → **Webview frontend** in Tauri):
  - Presentation, state management, layouts, themes, and confirmation dialogs.
  - Zero direct filesystem/ZIP business logic in UI views.

---

## 3. Manifest & Auto-Detection Logic

### 3.1 Full Ludusavi Manifest (`15,000+` Games)
- **Source:** Official Ludusavi manifest (`https://raw.githubusercontent.com/mtkennerly/ludusavi-manifest/master/data/manifest.yaml`).
- **Storage Optimization:**
  - Filter out non-Windows entries (`when` with `os: windows` or unspecified OS; `tags` containing `save` or default; skip registry-only entries and overly broad container roots like `<winUserProfile>/Documents`).
  - Extract only: `id` (slug), `name`, `savePathTemplates`, `processNames`, and `steam.id` (`SteamAppId`).
  - Store the bundled offline fallback gzip-compressed (`manifest.json.gz`, ~400–700 KB) and decompress in memory on startup.
- **Load Priority (`ManifestRepository`):**
  1. Cached user-updated `%AppData%\SaveBackupManager\manifest.json` (if present and valid).
  2. Embedded gzipped `manifest.json.gz` fallback (works 100% offline on first launch).
- **On-Demand Updates:** Settings includes an **"Update Manifest"** action that fetches either Ludusavi `manifest.yaml` or `manifest.json`, converts/saves it atomically, and updates `LastManifestUpdatedUtc`.

### 3.2 Path Resolution & Wildcards (`PathResolver`)
Pre-cache OS folder roots once per scan so scanning 15,000+ entries takes ~100ms:
- **Known Windows Placeholders:**
  - `<winUserProfile>`, `<winDocuments>`, `<winAppData>`, `<winLocalAppData>`, `<winLocalAppDataLow>`, `<winSavedGames>`, `<winPublic>`, `<winProgramData>`, `<osUserName>`, plus `%ENV_VAR%` expansion.
- **Steam `userdata` (`<steamUserdata>`):**
  - Discover Steam installation from Windows Registry (`HKCU\Software\Valve\Steam\SteamPath`) plus fallback locations (`C:\Program Files (x86)\Steam`, `C:\Program Files\Steam`).
  - Expand `<steamUserdata>` across all existing `<steamUserId>` subfolders under `Steam\userdata\`.
- **Per-User Wildcards (`<storeUserId>`, `<userId>`, `*`):**
  - Expand wildcard segments against existing directories on disk (e.g., `Saved Games\God of War Ragnarök\<storeUserId>` → `Saved Games\God of War Ragnarök\156081620`).

### 3.3 Discovery Merge & Override Protection (`GameDiscoveryService`)
When merging the manifest with saved `games.json`:
1. **Custom / User-Edited Protection:** If `IsCustomGame == true` or `IsUserCustomized == true`, **never** overwrite `SavePaths` or `ProcessNames` (only backfill `SteamAppId` if missing).
2. **Existing Auto-Detected Games (Pruning Rule):** Keep if **either** live save paths exist on disk **OR** backups exist under `<BackupRoot>/<SanitizedGameName>`. Prune only if **neither** live saves **nor** backups exist.
3. **New Manifest Games:** Add only if at least one resolved save path exists on disk. Every newly discovered game starts with `ActiveProfile = "Default"` and `Profiles = ["Default"]`.

---

## 4. Game Cover Art Resolution & Offline Fallback

Implemented in `CoverArtService` (async, non-blocking, never blocks UI startup):
1. **Custom Cover:** Use `game.CustomCoverPath` if set and file exists.
2. **Local Disk Cache:** Check `%AppData%\SaveBackupManager\cache\covers\<sanitizedId>.jpg`.
3. **Local Steam Cache:** If `SteamAppId` is known, check `<SteamInstall>\appcache\librarycache\<appId>_header.jpg` (and variants) directly on disk.
4. **Online Fetch (with Session-Miss Short-Circuit):**
   - If `SteamAppId` is missing (e.g., custom game), optionally query Steam's public Store search API once by game name.
   - Download official cover art from Steam's public CDN (`header.jpg` / `library_600x900_2x.jpg`) and cache to `%AppData%\SaveBackupManager\cache\covers\<sanitizedId>.jpg`.
   - Record misses in an in-memory session set so offline launches never retry repeatedly.
5. **Offline / Missing Fallback:** Render a clean dark-gradient surface (`HeroFallbackBrush`) with zero broken image icons.

---

## 5. Backup, Deduplication, Lock Checks & Restore Engine

### 5.1 Path Sanitization & Storage Layout
- **Sanitization (`PathSanitizer`):** Strip/replace invalid filename chars, trim trailing dots/spaces, reject reserved Windows device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1`–`9`, `LPT1`–`9`).
- **Backup Path:** `<BackupRoot>/<SanitizedGameName>/<SanitizedProfileName>/<Timestamp>.zip`
  - Default `<BackupRoot>`: `<MyDocuments>\GameBackups`.
  - Timestamp format: `yyyy-MM-dd_HH-mm-ss` (local time). Auto-suffix `_2`, `_3`, ... on same-second collisions.
  - Pre-restore safety snapshots use `<Timestamp>_pre-restore.zip`.
- **Atomic Writes:**
  - Always write archives to `<name>.zip.tmp`, flush/dispose, then promote via `File.Move(tmpPath, finalPath, overwrite: false)`. Delete `.tmp` in `catch`/`finally` on cancellation or error.
  - Config JSON files (`settings.json`, `games.json`, `manifest.json`) use `.tmp` → `File.Move(..., overwrite: true)`.

### 5.2 ZIP Internal Structure
- `__sbm_meta.json` at archive root (`SnapshotMetadata`: `SnapshotId`, `GameId`, `GameName`, `ProfileName`, `CreatedAtUtc`, `ContentHash`, `FileCount`, `UncompressedBytes`, `Note`, `IsPreRestore`, `Slots`).
- Save files stored under `slots/<slotIndex>/<relative-path>` (forward-slash normalized), preserving `LastWriteTime` clamped to valid ZIP DOS bounds (`1980-01-01` to `2107-12-31`).
- Default compression: `CompressionLevel.Fastest` (configurable: `Fastest`, `Optimal`, `NoCompression`).

### 5.3 SHA-256 Deduplication (`Sha256ContentHasher`)
- Enumerate all files across configured save slots in deterministic ordinal order of `(slotIndex, normalizedRelativePath)`.
- Stream slot index, UTF-8 relative path, byte length, and file bytes into `IncrementalHash(SHA256)`.
- `PrecheckBackupAsync` compares the live hash against the latest snapshot's `ContentHash` in the active profile:
  - If identical → return `DuplicateDetected` and prompt: *"Nothing has changed since your last backup. Do you still want to create a new backup?"*

### 5.4 Running-Game & File-Lock Protection (`ProcessLockChecker`)
- Normalize configured `ProcessNames` (strip `.exe`, case-insensitive) and match against running OS processes.
- Probe target save files for OS locks (`FileShare.ReadWrite` on backup, `FileShare.None` on live restore).
- Hard-block both Backup and Live Restore if the game is running or files are locked, displaying a `LockWarningDialog` with the blocking process/file names.

### 5.5 Live Clean-Replace Restore vs. Sandbox Test Restore
- **Live Restore (`RestoreSnapshotAsync`):**
  1. Run `ProcessLockChecker` (`requireWriteAccess: true`).
  2. Validate ZIP readability, `__sbm_meta.json`, and **Zip-Slip protection** (`Path.GetFullPath(dest)` must stay strictly inside `slotRoot`).
  3. If live save files exist at target paths, automatically create a `pre-restore` snapshot (`IsPreRestore = true`). (Skip if live folder is empty/missing.)
  4. **Clean-replace:** Delete orphan files/folders in target directories not present in the snapshot, extract entries, and restore `LastWriteTime`.
- **Sandbox Test Restore (`RestoreToSandboxAsync`):**
  - Runs the **exact same** ZIP validation, Zip-Slip protection, clean-replace extraction, and `LastWriteTime` restoration without touching live saves or requiring live locks/pre-restore.
  - **Critical Layout Rule (learned during testing):** Do **not** nest sandbox output under `<Profile>/<Timestamp>/slot_0/`. Extract directly into `<BackupRoot>/_SandboxRestore/<SanitizedGameName>/` (single-slot games mirror the live save folder 1:1; multi-slot games use `<SanitizedLeafName>` per slot) so the user can inspect or copy-paste the folder straight into the game's save directory.

---

## 6. UI Architecture, Dual Layouts & Theme System

### 6.1 Dual Layout Modes (`UiLayoutMode`)
Users can switch live between two clutter-free layouts (persisted in `settings.json`):
1. **`MasterDetail`:** Searchable left game rail (`280px`) with active vertical accent indicator + right `GameDetailView` canvas.
2. **`CardGrid`:** Responsive grid of rounded game cards (cover art or gradient fallback, active profile pill, last backup / snapshot count, quick **Back Up** button); clicking a card drills into full-width `GameDetailView` with a `← All Games` back button.

### 6.2 Core Views & User Flows
- **`GameDetailView`:** Hero header (game title, cover/gradient backdrop with dark scrim, save path pill with **Open Folder** and **Edit**), profile switcher pills (`Default`, `+ New Profile`), inline optional note + primary **Back Up Now** CTA + live progress bar, and newest-first snapshot list (`Restore`, `Test Restore`, `Edit Note`, `Delete`).
- **Dialogs:**
  - `ConfirmDialog`: Duplicate backup prompt, Live clean-replace restore confirmation, Delete snapshot, Remove game from library (leaves `.zip` backups untouched on disk).
  - `LockWarningDialog`: Lists running `.exe` processes and locked files.
  - `GameEditorDialog`: Add custom game or edit paths/process names/custom cover (`IsUserCustomized = true` on path/process edits).
  - `SettingsDialog`: `BackupRootPath` picker, `CompressionLevel`, `CheckRunningProcesses` toggle, `UiLayoutMode`, **Update Manifest** button, and **Theme Customizer**.

### 6.3 Live Theme Customizer (`ThemeService`)
- **Presets:** `EmberDark` (default: `#17181E` / `#F3F4F6` / `#FF6B35`), `ObsidianBlue` (`#0E0F12` / `#F3F4F6` / `#3B82F6`), `RoseSlate` (`#16141A` / `#F5F3F7` / `#F43F5E`), `EmeraldNight` (`#101715` / `#F0FDF4` / `#10B981`), and `Custom`.
- **Derived Token System:** From just 3 base colors (`BackgroundHex`, `ForegroundHex`, `AccentHex`), automatically derive `BgSurface`, `BgElevated`, `BgElevatedHover`, `BgSelected`, `BorderSubtle`, `BorderHover`, `TextSecondary`, `TextMuted`, `AccentHover`, `AccentPressed`, `AccentSubtle`, and `HeroFallbackBrush`—applying updates live without restarting.

### 6.4 Design Guardrails (for Tauri UI)
- Keep **Operate-mode restraint**: 40%+ breathing room, max 1 primary CTA per view, zero status-bar/IOPS/SHA-256 telemetry noise in the UI.
- Use `emil-design-eng` motion discipline: strong ease-out (`cubic-bezier(0.23, 1, 0.32, 1)`), tactile press scale (`0.97`), interruptible transitions, and zero animation on keyboard-driven search/list filtering.

---

## 7. Data Schemas (JSON)

### `settings.json` (`%AppData%\SaveBackupManager\settings.json`)
```json
{
  "schemaVersion": 1,
  "backupRootPath": "C:\\Users\\<User>\\Documents\\GameBackups",
  "compressionLevel": "Fastest",
  "checkRunningProcesses": true,
  "manifestUrl": "https://raw.githubusercontent.com/mtkennerly/ludusavi-manifest/master/data/manifest.yaml",
  "lastManifestUpdatedUtc": null,
  "layoutMode": "MasterDetail",
  "themePreset": "EmberDark",
  "backgroundHex": "#17181E",
  "foregroundHex": "#F3F4F6",
  "accentHex": "#FF6B35"
}
```

### `games.json` (`%AppData%\SaveBackupManager\games.json`)
```json
{
  "schemaVersion": 1,
  "games": [
    {
      "id": "god-of-war",
      "name": "God of War",
      "savePaths": ["C:\\Users\\<User>\\Saved Games\\God of War"],
      "processNames": ["GoW"],
      "activeProfile": "Default",
      "profiles": ["Default", "Modded"],
      "isCustomGame": false,
      "isUserCustomized": false,
      "steamAppId": 1593500,
      "customCoverPath": null
    }
  ]
}
```

### `__sbm_meta.json` (Embedded inside each Snapshot `.zip`)
```json
{
  "schemaVersion": 1,
  "snapshotId": "2026-12-06_20-37-14",
  "gameId": "god-of-war",
  "gameName": "God of War",
  "profileName": "Default",
  "createdAtUtc": "2026-12-06T17:37:14Z",
  "contentHash": "<sha256-hex>",
  "fileCount": 42,
  "uncompressedBytes": 18432000,
  "note": "Before Valkyrie Queen",
  "isPreRestore": false,
  "slots": [
    { "index": 0, "originalPath": "C:\\Users\\<User>\\Saved Games\\God of War" }
  ]
}
```

---

## 8. Tauri Migration Mapping

| Capability | .NET 10 / Avalonia (`v0.9.0`) | Tauri Equivalent (Rust + Web) |
|---|---|---|
| **Manifest Parsing** | `YamlDotNet` + `GZipStream` | `serde_yaml` + `flate2` + `serde_json` |
| **ZIP + Timestamps** | `System.IO.Compression` | `zip` crate + `filetime` / `walkdir` |
| **SHA-256 Dedupe** | `IncrementalHash` | `sha2` crate (streaming `BufReader`) |
| **Process / Lock Check** | `Process.GetProcesses()` + `FileStream` | `sysinfo` crate + Windows `CreateFileW` / `rstrtmgr` |
| **Cover Art & Cache** | `HttpClient` + `%AppData%\cache\covers` | `reqwest` + `tauri::path::BaseDirectory::AppData` |
| **UI & Design Craft** | Avalonia AXAML + `Tokens.axaml` | React/Svelte/Solid + CSS custom properties + native `impeccable` (`shot`, `critique`, `live`) & `emil-design-eng` |
