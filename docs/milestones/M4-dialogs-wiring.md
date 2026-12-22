# Milestone M4 — Dialogs, Settings Sheet, Edge Cases & Full IPC Wiring

- **Branch:** `milestone/m4-dialogs-wiring`
- **Execution Mode:** **Sequential** — requires M1, M2, and M3 merged into `main`.
- **Prerequisites:** M1 + M2 + M3 merged. Read `GEMINI.md`, `baseline.md` (§6.2–§6.3), and `docs/milestones/M0-scaffold.md` (§5 IPC signatures).

---

## 1. Objective

Build all 4 dialogs/sheets in the Prism UI design language and wire every frontend action end-to-end to the real Rust Tauri commands, Tauri `Channel<ProgressEvent>` streams, native file/folder pickers, and toast notifications.

---

## 2. Exact File Structure to Create / Update

```text
src/
├── components/
│   └── dialogs/
│       ├── ModalShell.tsx          # Accessible <dialog>/portal shell at --z-modal (110), Esc/backdrop close, focus trap
│       ├── ConfirmDialog.tsx       # Reusable confirm dialog (Duplicate backup, Live clean-replace restore, Delete snapshot, Remove game)
│       ├── LockWarningDialog.tsx   # Lists blocking runningProcesses & lockedFiles with "Retry" button
│       ├── GameEditorDialog.tsx    # Add custom game or edit paths, processNames, customCoverPath (sets isUserCustomized = true)
│       └── SettingsDialog.tsx      # Prism split-pane .modal--sheet (.snav 230px + .scontent grouped .card/.srow)
├── hooks/
│   └── useAppState.ts              # Complete real IPC wiring: discovery on launch, lazy cover resolution, backup/restore flows, cancel
└── lib/
    └── ipc.ts                      # Real Tauri Channel<ProgressEvent> + @tauri-apps/plugin-dialog folder/file pickers + mock fallback
```

---

## 3. Detailed Dialog & Flow Specifications

### 3.1 `ModalShell.tsx` & Z-Index Contract
- Renders into `document.body` via `createPortal` so overlays never clip inside `.sheet { overflow: hidden }`.
- Backdrop uses `--z-modal-backdrop: 100`; dialog uses `--z-modal: 110` with `.glass-strong` (or solid elevated surface in `.no-blur`).
- Any select/dropdown/tooltip inside a modal MUST use `--z-dropdown: 200` / `--z-tooltip: 400` so it renders **above** the modal.

### 3.2 `ConfirmDialog.tsx` (4 Exact Flows)
1. **Duplicate Backup Detected (`PrecheckStatus::DuplicateDetected`):**
   - Message: *"Nothing has changed since your last backup. Do you still want to create a new backup?"*
   - Actions: `Cancel` (secondary) + `Create Backup Anyway` (`.btn--primary`) → invokes `create_backup(..., forceDuplicate: true)`.
2. **Live Clean-Replace Restore:**
   - Message clearly explains: target save folder will be replaced cleanly with the selected snapshot, and an automatic `pre-restore` safety backup will be created first if live files exist.
   - Actions: `Cancel` + `Restore Save` (`.btn--danger-solid`).
3. **Delete Snapshot:**
   - Shows snapshot timestamp & note; warns that the `.zip` file will be permanently deleted.
   - Actions: `Cancel` + `Delete Snapshot` (`.btn--danger-solid`).
4. **Remove Game from Library:**
   - Explicitly reassures: *"Your `.zip` backup archives on disk will remain untouched."*
   - Actions: `Cancel` + `Remove from Library` (`.btn--danger`).

### 3.3 `LockWarningDialog.tsx`
- Triggered when `precheck_backup` returns `Locked` OR `restore_snapshot` returns `AppError::Locked`.
- Displays fixed `--warning` / `--danger` icon + title (*"Game is running or save files are locked"*).
- Renders two clear lists (when non-empty):
  - **Running Processes** (`.font-mono`, e.g., `GoW.exe`)
  - **Locked Files** (`.font-mono`, truncated cleanly with full-path tooltip)
- Actions: `Close` + `Retry` (re-runs the blocked backup or restore operation).

### 3.4 `GameEditorDialog.tsx`
- Modes: **Add Custom Game** (`isCustomGame: true`) and **Edit Game** (pre-populated from existing `GameEntry`).
- Fields:
  - **Game Name** (required).
  - **Save Paths** (list of paths with native folder picker via `@tauri-apps/plugin-dialog` `open({ directory: true })`, manual path input, Add Path, Remove Path — at least 1 path required).
  - **Process Names** (comma/chip list, e.g. `eldenring, start_protected_game`).
  - **Custom Cover Art** (optional image picker `jpg/png/webp` + Clear button).
- **Override Rule:** When editing an auto-detected game (`isCustomGame: false`), if `savePaths` or `processNames` changed, set `isUserCustomized = true` before calling `upsert_game`.

### 3.5 Split-Pane `SettingsDialog.tsx` (Prism `.modal--sheet`)
Follow Prism UI's split-pane settings pattern (`references/desktop-shell.md` §4):
- **Left `.snav` (`230px`):** Sticky search filter + 4 category items:
  1. **Storage** — `backupRootPath` display (`.font-mono`) + **Browse…** native folder picker + **Open Backups Folder**.
  2. **Backup & Safety** — `compressionLevel` (`Fastest`, `Optimal`, `NoCompression`), `checkRunningProcesses` switch.
  3. **Manifest & Discovery** — `manifestUrl` input, `lastManifestUpdatedUtc` readout (`.tnum`), **Update Manifest** button (with loading state + toast showing updated game count), **Rescan Library** button.
  4. **Appearance** — `layoutMode` (`MasterDetail` / `CardGrid`), `themeMode` (`Obsidian Dark` / `Porcelain Light`), `density` (`Comfortable` / `Compact`), `accentPreset` swatches (`Ember`, `Prism`, `Cyan`, `Emerald`, `Amber`, `Rose`, `Graphite`, `Custom` + hex input & color picker powered by `accent-engine.ts`), `noBlur` (Reduce Transparency) toggle.
- All Appearance changes apply **live immediately** via `applyTheme()` and persist atomically via `save_settings`.

### 3.6 Complete End-to-End IPC Wiring (`useAppState.ts`)
- **App Launch:** Load `get_settings()` → `applyTheme()` immediately → load `get_games()` → trigger background `discover_games()` (non-blocking) → lazily call `resolve_cover_art(gameId)` for visible games (caching in React state; never blocking UI).
- **Backup Flow:**
  1. Call `precheck_backup(gameId, activeProfile)`.
  2. `Locked` → open `LockWarningDialog`.
  3. `NoSaveFiles` → show clear warning toast (*"No save files found at the configured path."*).
  4. `DuplicateDetected` → open `ConfirmDialog` (Duplicate).
  5. `Ready` (or user confirms duplicate) → generate `operationId`, create Tauri `Channel<ProgressEvent>`, call `create_backup`, stream progress into `BackupActionBar`, refresh `list_snapshots` on finish, clear note input, show success toast.
- **Restore Flow:**
  - Live Restore → `ConfirmDialog` → `restore_snapshot` (catch `Locked` → `LockWarningDialog`) → refresh `list_snapshots` (so new `pre-restore` snapshot appears immediately!) → success toast.
  - Sandbox Test Restore → `restore_to_sandbox` → success toast with **Open Sandbox Folder** button calling `open_folder(result.sandboxDir)`.

---

## 4. Verification Gates (Definition of Done)

1. `cd src-tauri && cargo clippy --all-targets -- -D warnings && cargo test` exits 0.
2. `npx tsc --noEmit && npm run test -- --run && npm run build` exits 0.
3. Vitest covers: duplicate backup prompt flow, lock warning dialog rendering, settings live theme update, and `isUserCustomized` flag on path edit.
4. Browser preview mode (`npm run dev`): verify all 4 dialogs open, render above scrim without clipping, support Esc/keyboard navigation, and complete mocked backup/restore/settings flows cleanly.
5. Update M4 checkboxes in `ROADMAP.md`.
