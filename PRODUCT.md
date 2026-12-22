# PRODUCT.md — SaveBackupManager

## Product Identity
- **Name:** SaveBackupManager
- **Category:** Cross-platform desktop utility (Windows, Linux, macOS) built with Tauri v2, Rust, and React 19.
- **Surface Mode:** **Operate** — users open the app to complete a concrete task (back up a save before a boss/mod, switch profiles, or safely restore a snapshot) and leave quickly. Trust, clarity, and speed outrank visual spectacle.
- **Origin:** Ground-up Tauri + Rust rewrite of the `.NET 10 / Avalonia` v0.9.0 application, preserving 100% ZIP backup compatibility and full feature parity while elevating craft with **Prism UI (Obsidian Glass)**.

## Core User Jobs
1. **Zero-Friction Discovery:** Launch the app and immediately see PC games that actually have save files on disk (or existing backups), auto-detected from the 15,000+ game Ludusavi/PCGamingWiki manifest.
2. **One-Click Safe Backup:** Add an optional note and click **Back Up Now** to create an atomic, profile-isolated ZIP snapshot (`<BackupRoot>/<Game>/<Profile>/<Timestamp>.zip`) with SHA-256 duplicate detection and running-game/file-lock protection.
3. **Fearless Restore:** Restore any snapshot cleanly (with automatic `pre-restore` safety backup and Zip-Slip protection) or run a **Sandbox Test Restore** to inspect extracted files 1:1 before touching live saves.
4. **Full Manual Control:** Add custom/modded games, edit multiple save paths and process names, organize separate playthrough profiles (`Default`, `Modded`, `NG+`), and never lose manual overrides on manifest updates.

## Aesthetic & Craft Commitments
- **Visual System:** Prism UI (Obsidian Glass) — calm obsidian solid content sheet (`.sheet.solid`) paired with a floating frosted glass sidebar (`.sidebar.glass`), `EmberDark` (`#FF6B35`) default accent on Obsidian Dark, plus Porcelain Light, density toggle, 6 Prism accents, and a WCAG-AA custom accent picker.
- **Restraint:** Zero bottom status bar, zero telemetry noise (no IOPS/SHA-256 hex clutter in main UI), max 1 primary CTA per view, 40%+ breathing room, and zero animation on keyboard-driven search/filtering.
- **Accessibility & Performance:** WCAG 2.2 AA contrast on all text/accents, keyboard-navigable controls, `.tnum` tabular numerals for timestamps and sizes, full `.no-blur` and `prefers-reduced-motion` support, and ≤ 6 blurred surfaces visible simultaneously.
