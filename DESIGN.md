# DESIGN.md — SaveBackupManager Design System

SaveBackupManager implements **Prism UI (Obsidian Glass)** tuned for **Operate mode** — calm, solid surfaces for high-density save management paired with restrained liquid-glass floating chrome.

---

## 1. Visual Hierarchy & Shell Geometry

Two contrasting planes float inside one ambient canvas (`.win.canvas`), with **zero bottom status bar**:

- **`MasterDetail` (default):**
  - Floating `.sidebar.glass` (`248px` wide, `14px` radius, `8px` outer gutter). Collapses to a `60px` icon rail via the View Transitions API (`.sidebar-moving`) without animating `backdrop-filter` width per frame.
  - Solid `.sheet.solid` (`12px` radius, `8px` inset) housing the `52px` `.toolbar` and scrollable game detail workspace.
- **`CardGrid`:**
  - Sidebar hidden; `.sheet.solid` spans full width (`inset-inline: 8px`).
  - `52px` `.toolbar` houses search, `List | Grid` segmented toggle, Add Game, Refresh, Settings, and OS-aware window controls. Clicking any card drills into `GameDetailView` with `← All Games`.

### OS-Aware Frameless Window Radii
- Linux / default: `--win-radius: 12px`
- Windows 11 (`data-os="windows"`): `--win-radius: 8px` + native-feel `.caption` buttons
- macOS (`data-os="mac"`): `--win-radius: 11px`

---

## 2. Surfaces, Glass Restraint & Fallbacks

- **Obsidian Dark (default, `data-theme="dark"`):** `--bg-canvas` (`#07080b`) with radial ambient pools, `--surface-base` (`#0d0e13`), `--surface-raised` (`#14151c`), `--surface-sunken` (`#090a0e`).
- **Porcelain Light (`data-theme="light"`):** Cool crisp daylight surfaces (`#fbfbfd`, `#ffffff`).
- **Glass Budget:** Maximum **≤ 6 blurred surfaces visible simultaneously** (`aside.sidebar.glass`, active `<dialog>` panel, active toast stack).
- **Zero `backdrop-filter`** on `.game-item`, `.game-card`, `.snap-row`, badges, chips, or thumbnails.
- **Fallbacks:** `<html class="no-blur">` and `@media (prefers-reduced-transparency: reduce)` swap blur for solid rim + tint + shadow surfaces.

---

## 3. Typography & Numerals

- **UI / Body:** Local `@fontsource-variable/inter` (`13px` base, OpenType `"cv05" 1, "cv08" 1, "ss03" 1`).
- **Paths, Timestamps & Sizes:** Local `@fontsource-variable/jetbrains-mono` paired with `.tnum` (`font-variant-numeric: tabular-nums`) so snapshot timestamps, file counts, and byte sizes align cleanly without jitter.
- **Zero external font CDN requests.**

---

## 4. Accents & Fixed Semantic Status

- **Default Accent:** **EmberDark (`#FF6B35`)** applied via `setCustomAccent(document.documentElement, "#FF6B35", theme)` in `src/lib/theme.ts`.
- **Built-in Presets:** `ember`, `prism`, `cyan`, `emerald`, `amber`, `rose`, `graphite`.
- **Custom Accent Picker:** Free-form hex input + native color picker powered by `src/design/accent-engine.ts` plus a strict post-rounding AA nudge in `src/lib/theme.ts` guaranteeing **≥ 4.5:1 WCAG-AA** text contrast on `--surface-raised` in both dark and light modes.
- **Fixed Status Tokens:** `--success`, `--warning`, `--danger`, `--info`, `--neutral` never change with `data-accent`. Every status pairs **icon + text + color** (e.g., `Pre-restore` badge uses `--warning` + shield icon + text).

---

## 5. Density, Motion & Z-Index Ladder

- **Row Density:** `data-density="comfortable"` (`44px` snapshot rows, default) and `data-density="compact"` (`30px` rows).
- **Motion:** `80ms` press, `140ms` hover, `200ms` switches/controls, `320ms` View Transitions/dialogs. **Zero animation** on keyboard-driven search filtering. Progress bars animate compositor-only `transform: scaleX(var(--value))` (`.progress__fill`).
- **Action Restraint:** One primary CTA (`.btn--primary`: **Back Up Now**) per view. Destructive actions use `.btn--danger` / `.btn--danger-solid`.
- **Top-Layer Dialogs:** All 4 dialogs (`ConfirmDialog`, `LockWarningDialog`, `GameEditorDialog`, `SettingsDialog`) render via native `<dialog>` `showModal()` into `document.body`, eliminating clipping inside `.sheet { overflow: hidden }`, with Escape and pointer-outside light-dismiss support.
- **Z-Index Order:** `--z-base: 0` → `--z-chrome: 20` → `--z-sidebar: 30` → `--z-modal-backdrop: 100` → `--z-modal: 110` → `--z-dropdown: 200` → `--z-popover: 300` → `--z-tooltip: 400` → `--z-toast: 500`.

---

## 6. Component Architecture

- `src/design/` — Vendored MIT Prism UI (`tokens.css`, `base.css`, `components.css`, `accent-engine.ts`) + local `fonts.css`
- `src/styles/app.css` — App shell, dual layout, hero, snapshot rows, split-pane settings, and native `<dialog>` rules (semantic tokens only, zero hardcoded hex colors)
- `src/components/shell/` — `WindowChrome`, `SidebarRail`, `SheetToolbar`
- `src/components/library/` — `CoverArt`, `GameListItem`, `GameCardGrid`
- `src/components/detail/` — `HeroHeader`, `ProfileBar`, `BackupActionBar`, `SnapshotRow`, `GameDetailView`
- `src/components/dialogs/` — `ModalShell`, `ConfirmDialog`, `LockWarningDialog`, `GameEditorDialog`, `SettingsDialog`
- `src/components/common/` — `EmptyState`, `ToastViewport`
