<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="Waystone Icon" width="96" height="96" />
</p>

<h1 align="center">Waystone — Save Manager</h1>

<p align="center">
  <strong>Fast, safe, cross-platform PC game save backup & restore utility built with Tauri v2, Rust, and React.</strong>
</p>

<p align="center">
  <a href="README.md"><strong>English</strong></a> · <a href="README.tr.md">Türkçe</a>
</p>

<p align="center">
  <a href="https://github.com/mesar-e/Waystone-Save-Manager/releases/latest">
    <img src="https://img.shields.io/github/v/release/mesar-e/Waystone-Save-Manager?style=flat-square&color=FF6B35" alt="Latest Release" />
  </a>
  <img src="https://img.shields.io/badge/Tauri-v2-24C8D8?style=flat-square" alt="Tauri v2" />
  <img src="https://img.shields.io/badge/Backend-Rust-DEA584?style=flat-square" alt="Rust" />
  <img src="https://img.shields.io/badge/Platforms-Windows%20%7C%20Linux%20%7C%20macOS-555?style=flat-square" alt="Cross-platform" />
</p>

---

## Screenshots

<p align="center">
  <img src="docs/screenshots/master-detail.jpg" alt="Waystone — Master-Detail View (Ember + Aurora)" width="100%" />
</p>

<p align="center">
  <img src="docs/screenshots/card-grid.jpg" alt="Waystone — Card Grid View (Emerald + Magic Rings)" width="100%" />
</p>

---

## Features

- **21,000+ Game Auto-Detection (Offline-Ready):** Powered by the community [Ludusavi / PCGamingWiki](https://github.com/mtkennerly/ludusavi-manifest) manifest bundled directly inside the app, filtered to games that actually have save files or existing backups on your drive. Update the manifest on demand from Settings.
- **Full Manual Control:** Add custom or modded games, manage multiple save paths and process names, and never lose your manual overrides when updating the manifest.
- **Profile-Isolated ZIP Snapshots:** Organize separate playthroughs (`Default`, `Modded`, `NG+`, etc.) in clean, human-readable archives:
  ```text
  <BackupRoot>/<GameName>/<ProfileName>/<YYYY-MM-DD_HH-mm-ss>.zip
  ```
- **Safety-First Engine (Rust):**
  - **Atomic Writes:** Archives and config files write to `.tmp` and promote atomically — zero corrupted backups on crashes or cancellation.
  - **SHA-256 Deduplication:** Detects unchanged save states before creating duplicate backups and asks before proceeding.
  - **Running-Game & File-Lock Protection:** Blocks backup and live restore if the game process is running or save files are locked.
  - **Automatic Pre-Restore Safety Backup:** Automatically creates a `_pre-restore.zip` snapshot before any live clean-replace restore.
  - **1:1 Sandbox Test Restore:** Inspect any snapshot in `<BackupRoot>/_SandboxRestore/<GameName>/` without touching your live save files.
  - **Zip-Slip Protection:** Every extracted entry is strictly validated inside its target directory before disk mutation.
- **Automatic Cover Art:** Resolves custom covers, local Steam library cache, and Steam CDN headers asynchronously with clean offline fallbacks.
- **Dual Layouts & Personalization:**
  - Switch live between **List (Master-Detail)** and **Card Grid** views, plus **Comfortable** and **Compact** row density.
  - **Obsidian Dark** & **Porcelain Light** themes, curated accent presets (default **Ember** `#FF6B35`), and a WCAG-AA custom hex accent picker.
  - **Accent-Synced Ambient Backgrounds:** Choose between **Aurora**, **Shape Grid**, **Particle Rays**, **Magic Rings**, or **Off** — automatically pausing when minimized or while a fullscreen game is active for zero FPS impact.

---

## Download & Install

Grab the latest Windows build from the [**Releases**](https://github.com/mesar-e/Waystone-Save-Manager/releases/latest) page:

- **`Waystone_1.0.0_x64-setup.exe`** — Standard Windows installer (Start Menu shortcut + uninstaller).
- **`Waystone.exe`** — Standalone portable executable (zero installation required; uses Windows 10/11's built-in WebView2).

---

## Building from Source

### Prerequisites
- [Node.js](https://nodejs.org/) 20+
- [Rust](https://rustup.rs/) (stable toolchain)
- Platform Tauri v2 build tools (Windows: Visual Studio C++ Build Tools; Linux: `webkit2gtk` + `libayatana-appindicator`; macOS: Xcode Command Line Tools)

### Commands
```bash
# Install frontend dependencies
npm install

# Run native desktop app in development mode
npm run tauri dev

# Run browser UI preview (mocked IPC, no native window required)
npm run dev

# Run Rust & Frontend tests
cd src-tauri && cargo test && cd ..
npm run test -- --run

# Build production release & installers
npm run tauri build
```

---

## Backup & Config Paths

| Data | Default Location |
|---|---|
| **Backups** | `<Documents>/GameBackups/<Game>/<Profile>/<Timestamp>.zip` *(configurable in Settings)* |
| **Sandbox Test Restore** | `<BackupRoot>/_SandboxRestore/<Game>/` |
| **App Config & Cover Cache** | Windows: `%AppData%\SaveBackupManager\SaveBackupManagerTauri\config` <br/> Linux: `~/.config/SaveBackupManagerTauri` <br/> macOS: `~/Library/Application Support/com.SaveBackupManager.SaveBackupManagerTauri` |

> Removing a game from your library only removes it from `games.json` — your `.zip` backups on disk are **never** deleted.

---

## Acknowledgements
- Game save path database powered by [ludusavi-manifest](https://github.com/mtkennerly/ludusavi-manifest).
- Ambient background shaders adapted from [React Bits](https://reactbits.dev/).
