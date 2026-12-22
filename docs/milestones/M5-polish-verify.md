# Milestone M5 — Hardening, Impeccable + Prism UI Audit & Release Readiness

- **Branch:** `milestone/m5-polish-verify`
- **Execution Mode:** **Sequential (Final Gate)** — runs after M4 is merged into `main`.
- **Prerequisites:** M0–M4 merged. Read `GEMINI.md`, `PRODUCT.md`, `ROADMAP.md`, and `baseline.md`.

---

## 1. Objective

Perform a rigorous engineering, security, visual craft, and cross-platform release audit before calling v1.0 complete. Fix every defect found, document the final built design system in `DESIGN.md`, and verify the production build.

---

## 2. Hardening & Code Audit Checklist

### 2.1 Rust Engine & Security Audit
- [ ] Zero `.unwrap()` / `.expect()` in non-test production code paths (`src-tauri/src/`).
- [ ] Zero leftover `.tmp` files after errors or cancelled operations.
- [ ] Zip-Slip protection verified on `restore_snapshot` AND `restore_to_sandbox`.
- [ ] `delete_snapshot` validates target path is `.zip` and inside `backupRootPath`.
- [ ] `remove_game` never deletes `.zip` archives on disk.
- [ ] Sandbox restore extracts **1:1** into `<BackupRoot>/_SandboxRestore/<SanitizedGameName>/` (never `<Profile>/<Timestamp>/slot_0/`).
- [ ] `cargo clippy --all-targets -- -D warnings` and `cargo test` pass with zero warnings.

### 2.2 Prism UI & Impeccable Operate-Mode Visual Audit
Verify in Chromium / browser preview mode (`npm run dev`) across **1280×800** and **900×620** viewports:
- [ ] **Import order & tokens:** `tokens.css` → `base.css` → `components.css` load cleanly; zero hardcoded hex colors in React components (grep `#[0-9a-fA-F]{3,6}` across `src/components/`).
- [ ] **Glass budget:** ≤ 6 blurred surfaces visible simultaneously; **zero** `backdrop-filter` on game list rows, game cards, snapshot rows, badges, or chips.
- [ ] **No bottom status bar** and zero telemetry/SHA-256/IOPS noise in the UI.
- [ ] **One primary CTA per view** (`.btn--primary`); destructive actions use `.btn--danger` / `.btn--danger-solid`.
- [ ] **Theme matrix:** Obsidian Dark + `EmberDark` (`#FF6B35`), Porcelain Light + `EmberDark`, Prism built-in accents, and Custom Accent hex all pass WCAG-AA contrast (≥ 4.5:1 text on `--surface-raised`).
- [ ] **Density matrix:** `comfortable` (`44px`) and `compact` (`30px`) snapshot rows render without truncation glitches or overlapping hover action clusters.
- [ ] **Accessibility & fallbacks:**
  - `<html class="no-blur">` preserves clear plane separation via rim + tint + shadow.
  - `prefers-reduced-motion: reduce` stops shimmer/pulse loops cleanly.
  - `:focus-visible` shows `--focus-ring` on every interactive control.
  - Dropdowns/tooltips inside `SettingsDialog` and `GameEditorDialog` render **above** the modal scrim (`--z-dropdown: 200` > `--z-modal: 110`).
  - All timestamps, file counts, and byte sizes use `.tnum` (`tabular-nums`).
  - Zero animation on keyboard-driven search/list filtering.
- [ ] **Worst-case data stress check:** Long game title (80+ chars), long Windows save path, 0 games empty state, 0 snapshots empty state, 100+ snapshots scrolling smoothly.

### 2.3 Documentation & Release Packaging
- [ ] Generate `DESIGN.md` at repo root documenting the actual built Prism UI tokens, surfaces, accents, typography, spacing, and component patterns.
- [ ] Verify production frontend build (`npx tsc --noEmit && npm run build`) and Tauri bundling (`npm run tauri build -- --no-bundle` or full `npm run tauri build` when platform bundler deps are present).
- [ ] Update all remaining checkboxes in `ROADMAP.md` to `[x]`.

---

## 3. Final Verification Commands

```bash
# Rust checks
cd src-tauri
cargo check --all-targets
cargo clippy --all-targets -- -D warnings
cargo test

# Frontend checks
cd ..
npx tsc --noEmit
npm run test -- --run
npm run build
```

When all gates pass, commit and push `milestone/m5-polish-verify` (and merge to `main`), and report the complete verification summary.
