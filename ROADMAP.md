# ROADMAP.md — SaveBackupManager (Tauri v2 Rewrite)

> Complete v0.9.0 feature parity rewritten in **Tauri v2 + Rust + React 19 + TypeScript + Tailwind CSS v4** with the **Prism UI (Obsidian Glass)** design language and **Impeccable Operate-mode** craft.

---

## Milestone Dependency & Parallelism Map

```text
M0 (Scaffold & Contracts) [Sequential — Foundation]
 ├──► M1 (Rust Core Engine)          [Sequential after M0; internal modules parallelizable]
 ├──► M2 (Discovery & Cover Art)     [Parallelizable with M1 & M3 after M0]
 └──► M3 (Prism UI Shell & Layouts)  [Parallelizable with M1 & M2 after M0]
          │
          ▼ (Wait for M1 + M2 + M3)
      M4 (Dialogs & Full IPC Wiring) [Sequential]
          │
          ▼
      M5 (Audit, Hardening & Release)[Sequential — Final Gate]
```

---

## Milestones

### [x] M0 — Tauri v2 + React 19 + Prism UI Scaffold & Contracts
- **Branch:** `milestone/m0-scaffold`
- **Execution Mode:** Sequential (Foundation — unlocks M1, M2, M3)
- **Spec:** [docs/milestones/M0-scaffold.md](docs/milestones/M0-scaffold.md)
- **Deliverables:**
  - [x] Tauri v2 + Vite + React 19 + TypeScript + Tailwind CSS v4 + Vitest scaffold
  - [x] Vendored Prism UI assets (`src/design/`) + local Inter & JetBrains Mono variable fonts + `@theme inline` bridge
  - [x] Frameless cross-platform window config (`tauri.conf.json`) + plugins (`dialog`, `opener`)
  - [x] Locked Rust ↔ TypeScript IPC contracts (`src-tauri/src/models.rs` ↔ `src/types/ipc.ts`)
  - [x] Cross-platform atomic JSON store (`settings.json`, `games.json`) under `SaveBackupManagerTauri` config dir
  - [x] Mocked browser preview IPC layer (`src/lib/ipc.ts`, `src/lib/mockIpc.ts`)
  - [x] Passing `cargo check`, `cargo clippy -- -D warnings`, `cargo test`, `tsc --noEmit`, `npm test`, `npm run build`

### [x] M1 — Rust Core Engine (Sanitizer, SHA-256, Locks, Backup & Restore)
- **Branch:** `milestone/m1-core-engine`
- **Execution Mode:** Parallelizable with M2 & M3 (after M0); internal modules parallelizable
- **Spec:** [docs/milestones/M1-core-engine.md](docs/milestones/M1-core-engine.md)
- **Deliverables:**
  - [x] `PathSanitizer` (cross-platform + Windows reserved device name protection)
  - [x] `Sha256ContentHasher` (deterministic streaming `(slotIndex, normalizedRelativePath)` hash)
  - [x] `ProcessLockChecker` (cross-platform `sysinfo` + Windows/Unix file-lock probes)
  - [x] Atomic ZIP backup (`__sbm_meta.json`, DOS timestamp clamping, compression levels, `precheck_backup`, `Channel` progress + `AtomicBool` cancel)
  - [x] Live clean-replace restore (Zip-Slip guard + auto `pre-restore` snapshot) & 1:1 Sandbox Test Restore (`_SandboxRestore/<Game>/`)
  - [x] Snapshot listing, note editing, and deletion commands
  - [x] Full Rust unit & integration test suite (`tempfile::TempDir`)

### [x] M2 — Ludusavi Manifest, Cross-Platform Path Resolver, Discovery & Cover Art
- **Branch:** `milestone/m2-discovery-covers`
- **Execution Mode:** Parallelizable with M1 & M3 (after M0)
- **Spec:** [docs/milestones/M2-discovery-covers.md](docs/milestones/M2-discovery-covers.md)
- **Deliverables:**
  - [x] Full compacted cross-platform `src-tauri/resources/manifest.json.gz` + repeatable `scripts/build-manifest.mjs`
  - [x] `ManifestRepository` (cached `manifest.json` → bundled `.gz` fallback + on-demand atomic `update_manifest`)
  - [x] Cross-platform `PathResolver` (Windows/Linux/macOS placeholders, Steam `userdata` discovery, `<storeUserId>`/`*` wildcard expansion)
  - [x] `GameDiscoveryService` (merge with `games.json`, `isCustomGame`/`isUserCustomized` protection, live-OR-backup pruning rule)
  - [x] 5-tier async `CoverArtService` (custom → disk cache → Steam local cache → Steam API/CDN with session-miss short-circuit → fallback)
  - [x] Rust unit tests for path resolution, wildcards, merge/pruning, and cover fallback

### [x] M3 — Prism UI Desktop Shell, Dual Layouts & Live Theme Engine
- **Branch:** `milestone/m3-ui-shell`
- **Execution Mode:** Parallelizable with M1 & M2 (after M0) — develops & verifies against mocked IPC
- **Spec:** [docs/milestones/M3-ui-shell.md](docs/milestones/M3-ui-shell.md)
- **Deliverables:**
  - [x] Frameless `.win.canvas` + OS-aware window chrome (`data-os="windows" | "mac" | "linux"`, Windows `.caption` buttons, `.drag-region`)
  - [x] Live Theme Engine (`src/lib/theme.ts`: Obsidian/Porcelain, Comfortable/Compact, `EmberDark` default `#FF6B35`, 6 Prism accents, WCAG-AA custom hex picker)
  - [x] `MasterDetail` layout (`248px` collapsible `.sidebar.glass` via View Transitions + `.sheet.solid`)
  - [x] `CardGrid` layout (sidebar hidden, full-width `.sheet.solid` with `52px` `.toolbar`, responsive game cards, drill-in `← All Games`)
  - [x] `GameDetailView` (hero banner + scrim, save path pill, profile switcher pills, inline note + **Back Up Now** + compositor `.progress`, `44px`/`30px` snapshot rows with hover action cluster)
  - [x] Vitest unit tests + visual verification in browser preview mode

### [x] M4 — Dialogs, Settings Sheet, Edge Cases & Full IPC Wiring
- **Branch:** `milestone/m4-dialogs-wiring`
- **Execution Mode:** Sequential (after M1 + M2 + M3 are merged)
- **Spec:** [docs/milestones/M4-dialogs-wiring.md](docs/milestones/M4-dialogs-wiring.md)
- **Deliverables:**
  - [x] `ConfirmDialog` (duplicate backup, live clean-replace restore, delete snapshot, remove game from library)
  - [x] `LockWarningDialog` (blocking processes + locked files + Retry)
  - [x] `GameEditorDialog` (add/edit game, multi-path native folder picker, process names, custom cover, `isUserCustomized` flag)
  - [x] Split-pane `SettingsDialog` (`.modal--sheet` with `.snav` + `.scontent` cards: Storage, Backup, Manifest, Appearance)
  - [x] Full end-to-end wiring of all React views to real Rust Tauri commands, `Channel` progress, toasts, and empty/error states

### [x] M5 — Hardening, Impeccable + Prism UI Audit & Release Readiness
- **Branch:** `milestone/m5-polish-verify`
- **Execution Mode:** Sequential (Final Gate)
- **Spec:** [docs/milestones/M5-polish-verify.md](docs/milestones/M5-polish-verify.md)
- **Deliverables:**
  - [x] Full Rust + TypeScript + Vitest + Clippy green gate
  - [x] Prism UI & Impeccable Operate-mode visual audit (dark/light, compact/comfortable, `.no-blur`, `prefers-reduced-motion`, z-index above modals, ≤ 6 blurred surfaces, zero `backdrop-filter` on rows/cards)
  - [x] End-to-end verification checklist (discovery, backup, SHA-256 dedupe, lock block, live restore + `pre-restore`, 1:1 sandbox restore, manifest update, theme persistence)
  - [x] `DESIGN.md` generated/verified from built system + `tauri build` verification

### [x] M6 — Visual Identity Overhaul, Cover Art Fixes, Reveal Backup & React Bits Ambient Backgrounds
- **Branch:** `main` (local execution)
- **Spec:** [.gemini/plans/m6-identity-covers-ambient.md](.gemini/plans/m6-identity-covers-ambient.md)
- **Deliverables:**
  - [x] Cover art asset protocol scope (`["**"]`), CSP `https://asset.localhost`, `CoverArt` `failed` reset on `src` change, and Windows `\\?\` verbatim prefix stripping
  - [x] Cross-platform `reveal_in_folder` Rust command + frontend IPC + snapshot row **Reveal in Folder** action button
  - [x] Distinct unified full-bleed SaveBackupManager shell (`AppTopBar` 44px, flush docked `268px` library rail, `44×24` cover thumbs, `190px` cinematic hero, inline vault timeline snapshot rows, pink corner glow removed)
  - [x] React Bits Ambient Background system (`Aurora`, `Shape Grid`, `Particle Rays`, `Magic Rings`, `Off`) with accent-synced `getAmbientPalette`, focus/visibility/reduced-motion auto-pause, backwards-compatible `AppSettings.ambientBackground`, and Settings UI selector
  - [x] Passing Rust (`cargo check`, `clippy -- -D warnings`, 24/24 tests), Frontend (`tsc --noEmit`, 21/21 Vitest tests, `vite build`), and browser visual verification
