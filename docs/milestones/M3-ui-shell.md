# Milestone M3 — Prism UI Desktop Shell, Dual Layouts & Live Theme Engine

- **Branch:** `milestone/m3-ui-shell`
- **Execution Mode:** **Parallelizable with M1 & M2** (after M0 is merged) — develops and visually verifies against `src/lib/mockIpc.ts` in browser preview mode (`npm run dev`).
- **Prerequisites:** M0 merged. Read `GEMINI.md` (§2 Prism UI & Impeccable Operate-mode rules), `PRODUCT.md`, `baseline.md` (§6), and `src/design/tokens.css`.

---

## 1. Objective

Build the complete, production-grade **Prism UI (Obsidian Glass)** desktop interface for SaveBackupManager:
- Frameless cross-platform window chrome (`.win.canvas`, OS-aware radii & Windows `.caption` buttons, `.drag-region`).
- Live Theme Engine (`Obsidian Dark` / `Porcelain Light`, `Comfortable` / `Compact` density, `EmberDark` `#FF6B35` default + 6 Prism accents + WCAG-AA Custom Accent picker via `accent-engine.ts`).
- Dual layout switcher: **`MasterDetail`** (`248px` collapsible `.sidebar.glass` + `.sheet.solid`) and **`CardGrid`** (sidebar hidden, full-width `.sheet.solid` with `52px` `.toolbar`, drill-in `← All Games`).
- **`GameDetailView`**: Hero banner with dark scrim, save path pill, profile switcher pills, inline note + single primary **Back Up Now** CTA + compositor-only `.progress` bar, and high-density `44px`/`30px` snapshot rows with hover floating action clusters.
- **Zero bottom status bar** (pure calm `.sheet.solid` per `baseline.md`).

---

## 2. Exact File Structure to Create / Update

```text
src/
├── lib/
│   ├── theme.ts                  # applyTheme(settings): sets data-theme, data-density, data-accent, no-blur, setCustomAccent
│   ├── theme.test.ts             # Vitest tests for EmberDark default, presets, custom hex WCAG-AA, dark/light switching
│   ├── format.ts                 # formatBytes, formatRelativeTime, formatTimestamp (all rendered with .tnum)
│   └── os.ts                     # Detects windows | mac | linux and sets data-os on <html>
├── hooks/
│   └── useAppState.ts            # Central state hook: settings, games, selectedGameId, snapshots, searchQuery, activeProgress
├── components/
│   ├── shell/
│   │   ├── WindowChrome.tsx      # Frameless .win.canvas wrapper, .drag-region, OS-aware Windows .caption buttons
│   │   ├── SidebarRail.tsx       # 248px .sidebar.glass (MasterDetail), collapsible to 60px icon rail via View Transitions
│   │   └── SheetToolbar.tsx      # 52px .toolbar inside .sheet.solid (search in CardGrid, layout toggle, refresh, add, settings)
│   ├── library/
│   │   ├── GameListItem.tsx      # Sidebar game row (zero backdrop-filter, active accent indicator, cover thumb or monogram)
│   │   └── GameCardGrid.tsx      # Responsive CardGrid inside .sheet.solid (cover/gradient, profile pill, last backup, quick Back Up)
│   ├── detail/
│   │   ├── GameDetailView.tsx    # Full detail workspace (Hero + Profiles + Backup Action Bar + SnapshotList)
│   │   ├── HeroHeader.tsx        # Cover art or Prism dark-gradient fallback + scrim, title, save path pill (Open Folder / Edit)
│   │   ├── ProfileBar.tsx        # Profile switcher pills (Default, ..., + New Profile inline popover/input)
│   │   ├── BackupActionBar.tsx   # Inline optional note input + single .btn--primary "Back Up Now" + compositor .progress + Cancel
│   │   └── SnapshotRow.tsx       # 44px comfortable / 30px compact row (zero backdrop-filter), hover action cluster (Restore, Test Restore, Edit Note, Delete)
│   └── common/
│       ├── EmptyState.tsx        # Helpful Operate-mode empty states (No games detected, No snapshots yet, No search matches)
│       └── ToastViewport.tsx     # Portaled toast stack at --z-toast (500)
└── App.tsx                       # Composes WindowChrome + MasterDetail/CardGrid + GameDetailView + ToastViewport
```

---

## 3. Prism UI & Impeccable Operate-Mode Specifications

### 3.1 Live Theme Engine (`src/lib/theme.ts`)
`applyTheme(settings: AppSettings)` mutates `document.documentElement`:
1. `data-theme`: `"dark"` (Obsidian, default) or `"light"` (Porcelain).
2. `data-density`: `"comfortable"` (`44px` rows) or `"compact"` (`30px` rows).
3. `classList.toggle("no-blur", settings.noBlur)`.
4. Accent resolution:
   - If `accentPreset === "ember"`: `data-accent="prism"`, then call `setCustomAccent(document.documentElement, "#FF6B35", settings.themeMode)`.
   - If `accentPreset === "custom"`: `data-accent="prism"`, then call `setCustomAccent(document.documentElement, settings.customAccentHex, settings.themeMode)`.
   - Otherwise (`prism` | `cyan` | `emerald` | `amber` | `rose` | `graphite`): call `setCustomAccent(document.documentElement, null, settings.themeMode)` and set `data-accent={settings.accentPreset}`.
5. **No raw background/foreground hex overrides** — surfaces always derive from Prism's `tokens.css`.

### 3.2 Shell Geometry (`WindowChrome.tsx`, `SidebarRail.tsx`, `SheetToolbar.tsx`)
- Root container: `<div className="win canvas">` (`100vw × 100vh`, `overflow: hidden`).
- **No bottom status bar** anywhere in the DOM.
- **`MasterDetail` mode:**
  - `.sidebar.glass` positioned at `inset-inline-start: 8px; top: 8px; bottom: 8px; width: 248px; border-radius: 14px; z-index: var(--z-sidebar)`.
  - Sidebar contains: compact brand header + collapse-to-rail toggle (`60px` via `document.startViewTransition` with `.sidebar-moving`), instant search input (`.input` — **zero animation** on filtering), scrollable `.nav` with overflow fade masks (`data-more-above` / `data-more-below`), and bottom action footer (Add Game, Refresh, Settings).
  - `.sheet.solid` positioned at `inset-inline-start: 264px; top: 8px; inset-inline-end: 8px; bottom: 8px; border-radius: var(--radius-panel); background: var(--surface-base); box-shadow: var(--shadow-sheet)`.
  - Collapsed rail shifts `.sheet` to `calc(60px + 16px)`.
- **`CardGrid` mode:**
  - Sidebar is unmounted/hidden; `.sheet.solid` spans `inset-inline: 8px`.
  - Top `52px` `.toolbar` holds: `← All Games` (when drilled into a game) or Search input (when viewing grid), Layout Mode segmented toggle (`MasterDetail` | `CardGrid`), Refresh, Add Game, Settings, and on Windows the right-aligned `.caption` minimize/maximize/close buttons (`46px` wide, close hover `#c42b1c`).
  - Empty toolbar space carries `data-tauri-drag-region` (`.drag-region`); all interactive buttons carry `.no-drag`.

### 3.3 `GameDetailView` & `SnapshotRow` Craft Rules
- **Hero Header:** Cover art image (loaded via `resolveCoverArt` with `convertFileSrc` when in Tauri, or SVG/gradient fallback in browser mock) behind a subtle bottom-to-top dark scrim so title text is always ≥ 7:1 contrast. Below title: monotonic `.font-mono` save path pill with **Open Folder** and **Edit** buttons (`.tb-btn`).
- **Profile Bar:** Pill tabs for each profile in `game.profiles` (`Default` first) + `+ New Profile` button that opens an inline input/popover (no unnecessary modal!).
- **Backup Action Bar:** Single row with optional note input (`placeholder="Optional note (e.g. Before Valkyrie Queen)"`) and the **single `.btn--primary` CTA** on the view: **Back Up Now**.
  - While backing up/restoring: show Prism's compositor-only `.progress` bar (`transform: scaleX(var(--value))`) with `.tnum` file count + percentage and a **Cancel** button.
- **Snapshot List (`.solid` surface, zero `backdrop-filter`):**
  - Newest-first list of snapshots for `(game, activeProfile)`.
  - Comfortable (`44px`) / Compact (`30px`) density.
  - Shows: timestamp (`.font-mono .tnum`), optional `Pre-restore` badge (fixed `--warning` semantic token + icon, never accent), note text, file count & size (`.tnum`).
  - **Hover / Focus Floating Action Cluster:** `Restore`, `Test Restore`, `Edit Note` (inline edit or lightweight prompt), `Delete` (`.btn--danger`). Actions remain keyboard-accessible on `:focus-within`.

### 3.4 Non-Negotiable Visual Checks
- Total visible blurred surfaces (`backdrop-filter`) ≤ 6 (only `.sidebar.glass`, active popover/dialog, and toasts).
- **Zero** `backdrop-filter` on `GameListItem`, `GameCardGrid` cards, `SnapshotRow`, badges, or chips.
- **Zero** hardcoded hex colors in TSX/CSS components (only semantic CSS vars / `@theme inline` classes).
- All interactive controls implement default, hover, `:focus-visible` (`--focus-ring`), active (`80ms`), disabled, and loading states.

---

## 4. Verification Gates (Definition of Done)

1. `npx tsc --noEmit` exits 0.
2. `npm run test -- --run` passes `theme.test.ts` + component tests (layout toggle, instant search filtering, profile switching, density switching).
3. `npm run build` exits 0.
4. Start `npm run dev` (mocked browser preview mode) and visually verify in Chromium/browser:
   - `MasterDetail` (expanded + collapsed `60px` rail) and `CardGrid` (grid + drill-in `GameDetailView`).
   - `data-theme="dark"` (Obsidian + EmberDark `#FF6B35`) and `data-theme="light"` (Porcelain).
   - `data-density="comfortable"` and `data-density="compact"`.
   - `<html class="no-blur">` fallback remains crisp and legible.
5. Update M3 checkboxes in `ROADMAP.md`.
