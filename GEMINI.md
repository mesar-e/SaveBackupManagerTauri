# GEMINI.md — SaveBackupManager (Tauri v2 + Rust + React)

This file defines the non-negotiable engineering rules, architectural boundaries, design system constraints, and verification gates for **SaveBackupManager**. Every agent (local Lane 2 or remote milestone agent) MUST follow these rules strictly.

---

## 1. Architecture Invariants

1. **Strict Engine vs. UI Separation:**
   - **Rust Backend (`src-tauri/src/`):** Owns all filesystem I/O, ZIP creation/extraction, SHA-256 hashing, Ludusavi manifest parsing/updating, OS path resolution, process/file-lock checking, cover art fetching/caching, and atomic config persistence.
   - **React Frontend (`src/`):** Owns presentation, state management, layouts, themes, dialogs, and IPC calls only. **Zero** direct filesystem, ZIP, hashing, or external cover-art logic in TypeScript/React.
2. **Full Cross-Platform Runtime (Windows, Linux, macOS):**
   - Every Rust module MUST compile and pass tests on Windows, Linux, and macOS.
   - Gate OS-specific APIs cleanly behind `#[cfg(windows)]`, `#[cfg(target_os = "macos")]`, and `#[cfg(target_os = "linux")]` (or `#[cfg(unix)]`).
   - Config & cover cache directory: OS app config dir for `SaveBackupManagerTauri` (separate from `.NET` v0.9.0's `SaveBackupManager` so both apps can coexist safely).
   - Backup archives (`<BackupRoot>/<SanitizedGameName>/<SanitizedProfileName>/<Timestamp>.zip` + `__sbm_meta.json`): **100% compatible** with v0.9.0.
3. **Atomic Writes Everywhere:**
   - All ZIP archives MUST write to `<name>.zip.tmp`, flush/close, then promote atomically via `std::fs::rename`. Clean up `.tmp` on any error or cancellation.
   - All JSON config/cache files (`settings.json`, `games.json`, `manifest.json`) MUST write to `<file>.tmp` then atomically replace the target.
4. **Safety Non-Negotiables:**
   - **Zip-Slip Protection:** Every extracted ZIP entry MUST resolve strictly inside its target slot root after path normalization/canonicalization. Reject `..`, absolute paths, or drive-prefixed entries.
   - **Automatic Pre-Restore Safety:** Before live clean-replace restore, if live files exist at target paths, automatically create `<Timestamp>_pre-restore.zip` (`isPreRestore: true`).
   - **Sandbox Test Restore Layout:** Extract directly into `<BackupRoot>/_SandboxRestore/<SanitizedGameName>/` (1:1 mirror for single-slot games; `<SanitizedLeafName>` subfolder per slot for multi-slot games). **NEVER** nest under `<Profile>/<Timestamp>/slot_0/`.
   - **Override Protection:** Never overwrite `savePaths` or `processNames` during manifest discovery if `isCustomGame == true` or `isUserCustomized == true`.
   - **Non-Destructive Library Removal:** Removing a game from the library removes it from `games.json` only — `.zip` backups on disk MUST remain untouched.
5. **Mocked Browser Preview Mode:**
   - `src/lib/ipc.ts` MUST detect whether `window.__TAURI_INTERNALS__` is present.
   - When running in plain Vite (`npm run dev` in a browser without Tauri), transparently serve deterministic in-memory mock data (games, profiles, snapshots, simulated progress events, lock warning trigger, duplicate backup trigger) so UI milestones (M3–M5) can be visually verified in headless Chromium / browser without a native desktop window.

---

## 2. Design Language (Prism UI — Obsidian Glass + Impeccable Operate Mode)

Bundled MIT-licensed reference assets live in `docs/design/prism-ui/` (`tokens.css`, `base.css`, `components.css`, `accent-engine.ts`) and are vendored into `src/design/` in M0.

### Non-Negotiable Visual Rules
1. **CSS Import Order (Strict):**
   `@import "tailwindcss";` → `./design/fonts.css` → `./design/tokens.css` → `./design/base.css` → `./design/components.css` → `@theme inline` bridge in `src/index.css`.
2. **Fonts:** Local `@fontsource-variable/inter` (body/UI with `"cv05" 1, "cv08" 1, "ss03" 1`, `13px` base) + `@fontsource-variable/jetbrains-mono` (paths, timestamps, sizes with `.tnum` tabular numerals). No external Google Fonts CDN links.
3. **Two-Plane Shell Geometry:**
   - Outer `.win.canvas` (`--bg-canvas` + `--bg-ambient` radial pools).
   - **No bottom status bar** (zero IOPS/SHA-256/telemetry noise).
   - **`MasterDetail` mode:** Floating `248px` collapsible `.sidebar.glass` (`radius: 14px`, `8px` gutter; collapses to `60px` icon rail via View Transitions) + solid `.sheet.solid` (`radius: 12px`).
   - **`CardGrid` mode:** Sidebar hidden; `.sheet.solid` spans full width (`inset-inline: 8px`) with search, layout toggle, add game, refresh, and settings in the `52px` `.toolbar`.
4. **Glass Restraint & Performance:**
   - **At most 6 blurred surfaces visible at once** (sidebar, active dialog, active popover/menu, toast).
   - **NEVER** apply `backdrop-filter` to list rows, snapshot rows, game cards, badges, chips, or thumbnails.
   - **NEVER** animate `width`/`height` on `.glass*` elements per frame (use View Transitions or `transform`/`opacity`).
   - Always honor `.no-blur`, `@media (prefers-reduced-transparency: reduce)`, and `@media (prefers-reduced-motion: reduce)`.
5. **Theme & Accent Rules:**
   - Surface modes: Obsidian (`data-theme="dark"`, default) and Porcelain (`data-theme="light"`).
   - Density modes: `data-density="comfortable"` (`44px` rows, default) and `data-density="compact"` (`30px` rows).
   - Default brand accent: **EmberDark (`#FF6B35`)** applied via `setCustomAccent(document.documentElement, "#FF6B35", theme)`.
   - Presets: `ember` (`#FF6B35`), `prism`, `cyan`, `emerald`, `amber`, `rose`, `graphite`, plus `custom` free-form hex picker powered by `src/design/accent-engine.ts` (guarantees ≥ 4.5:1 WCAG-AA text contrast).
   - **No raw background/foreground hex overrides** — keep Prism's tuned Obsidian/Porcelain surface hierarchy intact.
6. **Operate-Mode Craft (Impeccable):**
   - **One primary CTA per view** (`.btn--primary`). Destructive actions use `.btn--danger` / `.btn--danger-solid` — never the primary accent.
   - **Status colors are fixed** (`--success`, `--warning`, `--danger`, `--info`, `--neutral`) and never follow `data-accent`. Always pair status with **icon + text + color**.
   - **Z-index discipline:** Keep Prism's exact token ladder (`--z-modal: 110` < `--z-dropdown: 200` < `--z-popover: 300` < `--z-tooltip: 400` < `--z-toast: 500`) so dropdowns and tooltips inside modals never clip behind the modal scrim.
   - **Motion discipline:** `80ms` press, `140ms` hover, `200ms` popover/switch, `320ms` dialog. **Zero animation on keyboard-driven search/list filtering.** Progress bars use compositor-only `transform: scaleX(var(--value))` (`.progress__fill`).
   - **No raw hardcoded hex colors** in components — use semantic CSS tokens / Tailwind `@theme inline` utilities only.

---

## 3. Git Workflow & Milestone Execution Protocol

- Execute **one milestone per feature branch** (`milestone/m0-scaffold`, `milestone/m1-core-engine`, `milestone/m2-discovery-covers`, `milestone/m3-ui-shell`, `milestone/m4-dialogs-wiring`, `milestone/m5-polish-verify`).
- Before starting a milestone, read:
  1. `GEMINI.md` (this file)
  2. `PRODUCT.md`
  3. `ROADMAP.md`
  4. The milestone's dedicated spec in `docs/milestones/M<N>-*.md`
- After completing a milestone and passing **all** verification gates, update the milestone's checkboxes in `ROADMAP.md`.

---

## 4. Required Verification Commands

Run these gates before marking any milestone complete (applicable subset per milestone):

```bash
# Rust backend (from src-tauri/)
cargo check --all-targets
cargo clippy --all-targets -- -D warnings
cargo test

# Frontend (from repo root)
npx tsc --noEmit
npm run test -- --run
npm run build
```

For UI milestones (M3, M4, M5), also start `npm run dev` (mocked browser preview mode) and visually verify in a browser / headless Chromium across dark/light themes, comfortable/compact density, `MasterDetail`/`CardGrid`, and `.no-blur`.
