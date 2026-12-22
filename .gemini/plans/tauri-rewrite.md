# SaveBackupManager Tauri v2 Rewrite — Master Plan Index

This is the Lane 1 master handoff index for Lane 2 and remote milestone agents.

## Source of Truth
- **Product Vision & Baseline:** [baseline.md](../../baseline.md) and [PRODUCT.md](../../PRODUCT.md)
- **Engineering & Design Rules:** [GEMINI.md](../../GEMINI.md)
- **Milestone Tracker:** [ROADMAP.md](../../ROADMAP.md)
- **Bundled Prism UI Assets (MIT):** `docs/design/prism-ui/` (`tokens.css`, `base.css`, `components.css`, `accent-engine.ts`)

## Locked Architectural Decisions (from Lane 1 `/grill-me`)
1. **Frontend Stack:** React 19 + TypeScript + Vite + Tailwind CSS v4 + Vitest.
2. **Design System:** Prism UI (Obsidian Glass) + Impeccable Operate mode. Surfaces use Prism Obsidian (`dark`, default) / Porcelain (`light`) + `comfortable`/`compact` density. Accents use `EmberDark` (`#FF6B35`) default + 6 Prism presets + WCAG-AA Custom Accent hex picker via `accent-engine.ts` (no raw background/foreground overrides).
3. **Shell Geometry:** No bottom status bar. `MasterDetail` uses a `248px` collapsible `.sidebar.glass` rail + `.sheet.solid`. `CardGrid` hides the sidebar for a full-width `.sheet.solid` with search, layout toggle, add game, refresh, and settings in the `52px` `.toolbar`.
4. **Cross-Platform Runtime:** Full Windows, Linux, and macOS support (OS-aware Ludusavi manifest filtering, OS path resolvers, `sysinfo` + OS file-lock probes, OS-aware frameless window chrome).
5. **Data Compatibility:** 100% v0.9.0-compatible ZIP backup layout (`<BackupRoot>/<Game>/<Profile>/<Timestamp>.zip` + `__sbm_meta.json`), with separate app config/cache dir (`SaveBackupManagerTauri`) so v0.9.0 and Tauri coexist safely.
6. **Offline Manifest:** Full compacted cross-platform `src-tauri/resources/manifest.json.gz` committed in the repo + repeatable `scripts/build-manifest.mjs`.
7. **Feature Scope:** Exact v0.9.0 parity for profiles and snapshots.
8. **Execution & Verification:** One feature branch per milestone (`milestone/m<N>-*`), strict Rust (`cargo test`, `clippy -D warnings`) + Frontend (`tsc --noEmit`, `vitest`, `vite build`) gates, plus a mocked browser preview mode (`npm run dev`) for headless visual verification.

## Autonomous Milestone-by-Milestone Execution Loop (Lane 2 / Remote Agent)

Work through every milestone **one by one in order (`M0` → `M1` → `M2` → `M3` → `M4` → `M5`)** until the entire project is complete:
1. Check out a feature branch for the current milestone (`milestone/m<N>-<slug>` from the latest `main`), or continue cleanly from the previous merged milestone.
2. Read `GEMINI.md`, `PRODUCT.md`, `ROADMAP.md`, and the milestone's dedicated spec (`docs/milestones/M<N>-*.md`).
3. Implement every deliverable in the milestone spec without skipping edge cases or leaving stubs.
4. Run **all** verification gates for that milestone (`cargo check`, `cargo clippy -- -D warnings`, `cargo test`, `npx tsc --noEmit`, `npm run test -- --run`, `npm run build`, plus browser visual verification for M3–M5). Fix every failure before moving on.
5. Update the milestone's checkboxes in `ROADMAP.md`.
6. Commit all changes with a clear milestone commit message, **push the branch to `origin`** (and merge/fast-forward `main` + push `origin/main` if running autonomously without a PR reviewer), and **immediately proceed to the next milestone** until `M5` is verified and pushed.

## Milestone Specifications
- **M0 (Sequential — Foundation):** [docs/milestones/M0-scaffold.md](../../docs/milestones/M0-scaffold.md)
- **M1 (Parallelizable after M0):** [docs/milestones/M1-core-engine.md](../../docs/milestones/M1-core-engine.md)
- **M2 (Parallelizable after M0):** [docs/milestones/M2-discovery-covers.md](../../docs/milestones/M2-discovery-covers.md)
- **M3 (Parallelizable after M0):** [docs/milestones/M3-ui-shell.md](../../docs/milestones/M3-ui-shell.md)
- **M4 (Sequential after M1+M2+M3):** [docs/milestones/M4-dialogs-wiring.md](../../docs/milestones/M4-dialogs-wiring.md)
- **M5 (Sequential — Final Gate):** [docs/milestones/M5-polish-verify.md](../../docs/milestones/M5-polish-verify.md)
