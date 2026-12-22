# Milestone M0 — Tauri v2 + React 19 + Prism UI Scaffold & Contracts

- **Branch:** `milestone/m0-scaffold`
- **Execution Mode:** **Sequential (Foundation)** — must merge before M1, M2, and M3 begin.
- **Prerequisites:** Read `GEMINI.md`, `PRODUCT.md`, `ROADMAP.md`, and `baseline.md`.

---

## 1. Objective

Bootstrap a clean, compiling, cross-platform **Tauri v2 + Rust + React 19 + TypeScript + Vite + Tailwind CSS v4 + Vitest** repository with:
1. Vendored **Prism UI (Obsidian Glass)** design assets + local Inter & JetBrains Mono variable fonts + Tailwind v4 `@theme inline` bridge.
2. Locked **Rust ↔ TypeScript IPC data models** (`src-tauri/src/models.rs` ↔ `src/types/ipc.ts`) and all Tauri command signatures registered as typed stubs.
3. Cross-platform **atomic JSON config persistence** (`settings.json`, `games.json`) under the OS app config directory for `SaveBackupManagerTauri`.
4. **Mocked Browser Preview Mode** (`src/lib/ipc.ts` + `src/lib/mockIpc.ts`) so `npm run dev` renders realistic interactive state in plain Chromium without a native Tauri window.

---

## 2. Exact File Structure to Create

```text
.
├── index.html
├── package.json
├── tsconfig.json
├── tsconfig.node.json
├── vite.config.ts
├── vitest.config.ts
├── .gitignore
├── src/
│   ├── main.tsx
│   ├── App.tsx                       # Minimal Prism-styled smoke shell verifying fonts/tokens/IPC
│   ├── index.css                     # Tailwind v4 + Prism CSS import order + @theme inline bridge
│   ├── design/
│   │   ├── fonts.css                 # @fontsource-variable/inter + jetbrains-mono (font-display: block)
│   │   ├── tokens.css                # Copied verbatim from docs/design/prism-ui/tokens.css
│   │   ├── base.css                  # Copied verbatim from docs/design/prism-ui/base.css
│   │   ├── components.css            # Copied verbatim from docs/design/prism-ui/components.css
│   │   └── accent-engine.ts          # Copied verbatim from docs/design/prism-ui/accent-engine.ts
│   ├── types/
│   │   └── ipc.ts                    # Locked TypeScript mirror of src-tauri/src/models.rs
│   └── lib/
│       ├── ipc.ts                    # Tauri invoke/Channel wrapper with automatic browser mock fallback
│       ├── mockIpc.ts                # Deterministic in-memory mock data & simulated progress for browser mode
│       └── ipc.test.ts               # Vitest tests for mock IPC fallback & contract shapes
└── src-tauri/
    ├── Cargo.toml
    ├── build.rs
    ├── tauri.conf.json
    ├── capabilities/
    │   └── default.json              # Tauri v2 ACL permissions (window controls, dialog, opener)
    ├── icons/                        # Standard Tauri placeholder icons
    └── src/
        ├── main.rs                   # Thin entry calling lib::run()
        ├── lib.rs                    # Tauri builder, plugins, AppState, invoke_handler registration
        ├── error.rs                  # Unified AppError enum (thiserror + serde Serialize)
        ├── models.rs                 # Locked Rust structs/enums matching src/types/ipc.ts
        ├── config/
        │   ├── mod.rs
        │   └── store.rs              # Cross-platform AppConfig dir + atomic settings.json & games.json R/W
        └── commands/
            ├── mod.rs
            ├── config.rs             # Real: get_settings, save_settings, get_games, save_game, remove_game, open_folder
            ├── backup.rs             # Stubs returning AppError::NotImplemented (implemented in M1)
            └── discovery.rs          # Stubs returning AppError::NotImplemented (implemented in M2)
```

---

## 3. Dependencies & Tooling

### Frontend (`package.json`)
- **Runtime:** `react` (`^19`), `react-dom` (`^19`), `@tauri-apps/api` (`^2`), `@tauri-apps/plugin-dialog` (`^2`), `@tauri-apps/plugin-opener` (`^2`), `lucide-react`, `@fontsource-variable/inter`, `@fontsource-variable/jetbrains-mono`.
- **Dev:** `typescript` (`^5.7`), `vite` (`^6`), `@vitejs/plugin-react`, `tailwindcss` (`^4`), `@tailwindcss/vite`, `@tauri-apps/cli` (`^2`), `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`, `@types/react`, `@types/react-dom`.
- **Scripts:**
  - `"dev": "vite"`
  - `"build": "tsc --noEmit && vite build"`
  - `"test": "vitest"`
  - `"tauri": "tauri"`

### Rust (`src-tauri/Cargo.toml`)
- `tauri` (`2`, features: `["protocol-asset"]` if using asset protocol for local covers, or base64/asset URL — enable `"protocol-asset"`), `tauri-plugin-dialog` (`2`), `tauri-plugin-opener` (`2`)
- `serde` (`1`, features: `["derive"]`), `serde_json` (`1`)
- `thiserror` (`2`), `tokio` (`1`, features: `["sync", "rt-multi-thread", "fs", "time"]`)
- `directories` (`6`), `chrono` (`0.4`, features: `["serde"]`)
- `tauri-build` (`2`) in `[build-dependencies]`
- `tempfile` (`3`) in `[dev-dependencies]`

### Tauri Window Config (`src-tauri/tauri.conf.json`)
- `identifier`: `"com.savebackupmanager.tauri"`
- `productName`: `"SaveBackupManager"`
- Main window `"main"`:
  - `title`: `"SaveBackupManager"`
  - `width`: `1120`, `height`: `740`, `minWidth`: `860`, `minHeight`: `560`
  - `decorations`: `false`
  - `transparent`: `true`
  - `resizable`: `true`
- Capabilities (`capabilities/default.json`): allow `core:default`, `core:window:allow-minimize`, `core:window:allow-toggle-maximize`, `core:window:allow-close`, `core:window:allow-start-dragging`, `core:window:allow-is-maximized`, `dialog:default`, `opener:default`.

---

## 4. Locked Data Contracts (`src-tauri/src/models.rs` ↔ `src/types/ipc.ts`)

All Rust structs MUST use `#[serde(rename_all = "camelCase")]`.

### `AppSettings` (`settings.json`)
```ts
export type CompressionLevel = "Fastest" | "Optimal" | "NoCompression";
export type UiLayoutMode = "MasterDetail" | "CardGrid";
export type ThemeMode = "dark" | "light";
export type DensityMode = "comfortable" | "compact";
export type AccentPreset =
  | "ember"      // Default: #FF6B35 via accent-engine.ts
  | "prism"
  | "cyan"
  | "emerald"
  | "amber"
  | "rose"
  | "graphite"
  | "custom";

export interface AppSettings {
  schemaVersion: number;            // 1
  backupRootPath: string;           // Default: <Documents>/GameBackups (fallback <Home>/GameBackups)
  compressionLevel: CompressionLevel; // Default: "Fastest"
  checkRunningProcesses: boolean;   // Default: true
  manifestUrl: string;              // Default: "https://raw.githubusercontent.com/mtkennerly/ludusavi-manifest/master/data/manifest.yaml"
  lastManifestUpdatedUtc: string | null;
  layoutMode: UiLayoutMode;         // Default: "MasterDetail"
  themeMode: ThemeMode;             // Default: "dark"
  density: DensityMode;             // Default: "comfortable"
  accentPreset: AccentPreset;       // Default: "ember"
  customAccentHex: string;          // Default: "#FF6B35" (used when accentPreset === "custom")
  noBlur: boolean;                  // Default: false
}
```

### `GameEntry` & `GamesStore` (`games.json`)
```ts
export interface GameEntry {
  id: string;                       // Sanitized slug
  name: string;
  savePaths: string[];
  processNames: string[];
  activeProfile: string;            // Default: "Default"
  profiles: string[];               // Always includes "Default"
  isCustomGame: boolean;
  isUserCustomized: boolean;
  steamAppId: number | null;
  customCoverPath: string | null;
}

export interface GamesStore {
  schemaVersion: number;            // 1
  games: GameEntry[];
}
```

### `SnapshotMetadata` (`__sbm_meta.json` inside `.zip` — 100% v0.9.0 compatible!)
```ts
export interface SnapshotSlot {
  index: number;
  originalPath: string;
}

export interface SnapshotMetadata {
  schemaVersion: number;            // 1
  snapshotId: string;               // e.g. "2026-12-06_20-37-14"
  gameId: string;
  gameName: string;
  profileName: string;
  createdAtUtc: string;             // RFC3339 UTC
  contentHash: string;              // Lowercase hex SHA-256
  fileCount: number;
  uncompressedBytes: number;
  note: string | null;
  isPreRestore: boolean;
  slots: SnapshotSlot[];
}

export interface SnapshotInfo {
  zipPath: string;
  compressedBytes: number;
  metadata: SnapshotMetadata;
}
```

### Operation Payloads, Progress & Lock Reports
```ts
export interface LockReport {
  runningProcesses: string[];
  lockedFiles: string[];
}

export type PrecheckStatus = "Ready" | "DuplicateDetected" | "Locked" | "NoSaveFiles";

export interface BackupPrecheckResult {
  status: PrecheckStatus;
  contentHash: string | null;
  latestSnapshotId: string | null;
  lockReport: LockReport | null;
}

export interface ProgressEvent {
  operationId: string;
  processedFiles: number;
  totalFiles: number;
  processedBytes: number;
  totalBytes: number;
  currentFile: string;
}

export interface SandboxRestoreResult {
  sandboxDir: string;
  restoredFiles: number;
}

export interface ManifestUpdateResult {
  gameCount: number;
  updatedAtUtc: string;
}
```

---

## 5. Locked Tauri Command Signatures

Every command returns `Result<T, AppError>` where `AppError` serializes as `{ code: string; message: string; lockReport?: LockReport }`.

| Command | Arguments | Return | Implemented In |
|---|---|---|---|
| `get_settings` | none | `AppSettings` | M0 |
| `save_settings` | `settings: AppSettings` | `AppSettings` | M0 |
| `get_games` | none | `GameEntry[]` | M0 |
| `upsert_game` | `game: GameEntry` | `GameEntry` | M0 |
| `remove_game` | `gameId: string` | `void` | M0 (removes from `games.json` only, leaves `.zip` files untouched) |
| `create_profile` | `gameId: string, profileName: string` | `GameEntry` | M0 |
| `set_active_profile` | `gameId: string, profileName: string` | `GameEntry` | M0 |
| `open_folder` | `path: string` | `void` | M0 (via `tauri-plugin-opener`) |
| `precheck_backup` | `gameId: string, profileName: string` | `BackupPrecheckResult` | M1 |
| `create_backup` | `gameId: string, profileName: string, note: string \| null, forceDuplicate: boolean, operationId: string, onProgress: Channel<ProgressEvent>` | `SnapshotInfo` | M1 |
| `cancel_operation` | `operationId: string` | `void` | M1 |
| `list_snapshots` | `gameId: string, profileName: string` | `SnapshotInfo[]` | M1 |
| `update_snapshot_note` | `zipPath: string, note: string \| null` | `SnapshotInfo` | M1 |
| `delete_snapshot` | `zipPath: string` | `void` | M1 |
| `restore_snapshot` | `gameId: string, zipPath: string, operationId: string, onProgress: Channel<ProgressEvent>` | `void` | M1 |
| `restore_to_sandbox` | `gameId: string, zipPath: string, operationId: string, onProgress: Channel<ProgressEvent>` | `SandboxRestoreResult` | M1 |
| `discover_games` | none | `GameEntry[]` | M2 |
| `update_manifest` | none | `ManifestUpdateResult` | M2 |
| `resolve_cover_art` | `gameId: string` | `string \| null` (local file path / asset URL or `null`) | M2 |

---

## 6. Atomic Config Store Details (`src-tauri/src/config/store.rs`)

- Resolve config root via `directories::ProjectDirs::from("com", "SaveBackupManager", "SaveBackupManagerTauri")` (fallback to `dirs` or temp path in tests).
- Expose `ConfigStore::new(root_dir: PathBuf)` so unit tests pass `tempfile::TempDir`.
- Atomic write helper `write_json_atomic(path, value)`:
  1. Ensure parent dir exists.
  2. Write pretty JSON to `<path>.tmp`, `sync_all()`.
  3. Rename `<path>.tmp` → `<path>`. (On Windows, if target exists, remove/replace safely or use `fs::rename` fallback).
- On first load if `settings.json` is missing, return `AppSettings::default()` and persist it.

---

## 7. Prism CSS & `index.html` Setup

- `index.html`: `<html lang="en" data-theme="dark" data-accent="prism" data-density="comfortable" data-window="main">`
- `src/index.css`: Follow `GEMINI.md` §2 import order + full Tailwind v4 `@theme inline` bridge mapping `--color-canvas`, `--color-surface`, `--color-raised`, `--color-fg`, `--color-accent`, `--color-accent-solid`, `--color-danger`, `--radius-panel`, `--shadow-sheet`, etc.
- `src/design/`: Copy all 4 files verbatim from `docs/design/prism-ui/`.

---

## 8. Verification Gates (Definition of Done)

1. `cd src-tauri && cargo check --all-targets` exits 0.
2. `cd src-tauri && cargo clippy --all-targets -- -D warnings` exits 0.
3. `cd src-tauri && cargo test` passes atomic config store & serialization round-trip tests.
4. `npx tsc --noEmit` exits 0.
5. `npm run test -- --run` passes `ipc.test.ts` (verifying browser mock fallback & contract shapes).
6. `npm run build` exits 0 with zero errors.
7. Update M0 checkboxes in `ROADMAP.md`.
