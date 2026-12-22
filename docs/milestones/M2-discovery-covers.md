# Milestone M2 — Ludusavi Manifest, Cross-Platform Path Resolver, Discovery & Cover Art

- **Branch:** `milestone/m2-discovery-covers`
- **Execution Mode:** **Parallelizable with M1 & M3** (after M0 is merged).
- **Prerequisites:** M0 merged. Read `GEMINI.md`, `baseline.md` (§3 & §4), and `src-tauri/src/models.rs`.

---

## 1. Objective

Implement fast (~100ms) cross-platform auto-detection of installed PC games from the 15,000+ game Ludusavi manifest, safe merging with user overrides in `games.json`, on-demand manifest updates, and 5-tier non-blocking cover art resolution with offline fallback.

---

## 2. Exact File Structure & Crates

### Additional Crates (`src-tauri/Cargo.toml`)
- `flate2` (`1`) — gzip decompression/compression of `manifest.json.gz`
- `serde_yaml` (`0.9`) — parsing Ludusavi `manifest.yaml` on demand
- `reqwest` (`0.12`, features: `["json", "rustls-tls"]`, default-features = false) — manifest & Steam cover art HTTP fetches
- `glob` (`0.3`) — wildcard segment expansion
- `[target.'cfg(windows)'.dependencies]`: `winreg` (`0.55`) — Steam install path registry lookup

### New / Updated Files
```text
scripts/
└── build-manifest.mjs            # Repeatable Node script to fetch & compact Ludusavi YAML -> manifest.json.gz
src-tauri/
├── resources/
│   └── manifest.json.gz          # Committed full compacted cross-platform manifest (~600 KB - 1 MB)
├── tauri.conf.json               # Register "resources/manifest.json.gz" in bundle.resources (or include_bytes!)
└── src/
    ├── discovery/
    │   ├── mod.rs
    │   ├── manifest.rs           # Compact manifest schema, embedded .gz loader, atomic update_manifest
    │   ├── path_resolver.rs      # Cross-platform OS placeholders, Steam userdata, wildcard expansion
    │   └── service.rs            # Merge with games.json, override protection, live-OR-backup pruning
    ├── covers/
    │   ├── mod.rs
    │   └── service.rs            # 5-tier CoverArtService + in-memory session-miss cache
    └── commands/
        └── discovery.rs          # Replace M0 stubs: discover_games, update_manifest, resolve_cover_art
```

> **Note on Bundling:** Embedding `include_bytes!("../../resources/manifest.json.gz")` directly in `manifest.rs` guarantees zero missing-resource-path issues across dev, tests, and packaged builds on Windows/Linux/macOS.

---

## 3. Compact Cross-Platform Manifest Format

### Schema (`CompactManifest` inside `manifest.json.gz` and cached `manifest.json`)
```rust
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompactManifest {
    pub schema_version: u32, // 1
    pub games: Vec<ManifestGame>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManifestGame {
    pub id: String,                         // Slugified game name
    pub name: String,
    pub paths_windows: Vec<String>,
    pub paths_linux: Vec<String>,
    pub paths_macos: Vec<String>,
    pub process_names: Vec<String>,
    pub steam_app_id: Option<u32>,
}
```

### Filtering Rules (shared by `scripts/build-manifest.mjs` and Rust `update_manifest`)
When parsing Ludusavi `manifest.yaml` (`https://raw.githubusercontent.com/mtkennerly/ludusavi-manifest/master/data/manifest.yaml`):
1. Keep only `files` entries (skip `registry`-only entries).
2. For each file path entry:
   - Keep if `tags` is absent/empty OR contains `"save"`.
   - Skip overly broad container roots (exact matches or trailing slash): `<winUserProfile>`, `<winDocuments>`, `<winAppData>`, `<winLocalAppData>`, `<winLocalAppDataLow>`, `<winSavedGames>`, `<winPublic>`, `<winProgramData>`, `<home>`, `<xdgData>`, `<xdgConfig>`.
   - Route into `paths_windows`, `paths_linux`, `paths_macos` based on `when[].os` (if `when` has no `os` constraint, route based on placeholder prefix: `<win*>` → Windows, `<xdg*>` → Linux, `Library/Application Support` → macOS, `<steamUserdata>`/`<base>` → all applicable OSes).
3. Extract `steam.id` → `steam_app_id` (if valid integer).
4. Extract launch executable basenames (if present in `launch`) into `process_names`.
5. Omit games that end up with zero paths across all 3 OSes.

### `ManifestRepository` Load Priority
1. Cached user-updated `<AppConfigDir>/manifest.json` (if present and valid JSON).
2. Embedded `include_bytes!("../../resources/manifest.json.gz")` decompressed in memory via `flate2::read::GzDecoder`.

### `update_manifest` Command
- Fetch `settings.manifest_url` via `reqwest` (30s timeout).
- Auto-detect YAML vs. JSON; parse & compact using the exact filtering rules above.
- Atomically write `<AppConfigDir>/manifest.json.tmp` → `manifest.json`.
- Update `settings.last_manifest_updated_utc = Some(Utc::now().to_rfc3339())` and persist `settings.json`.
- Return `ManifestUpdateResult { game_count, updated_at_utc }`.

---

## 4. Cross-Platform `PathResolver` (`discovery/path_resolver.rs`)

Pre-compute an `OsPathContext` **once per scan** so scanning 15,000+ entries finishes in ~100ms:

### Windows Placeholders (`#[cfg(windows)]` + testable via injected `OsPathContext`)
- `<winUserProfile>`, `<home>` → user home dir
- `<winDocuments>` → Documents folder
- `<winAppData>` → `%APPDATA%`
- `<winLocalAppData>` → `%LOCALAPPDATA%`
- `<winLocalAppDataLow>` → `%USERPROFILE%\AppData\LocalLow`
- `<winSavedGames>` → `%USERPROFILE%\Saved Games`
- `<winPublic>` → `%PUBLIC%`
- `<winProgramData>` → `%PROGRAMDATA%`
- `<osUserName>` → current OS username
- `%ENV_VAR%` expansion
- Steam roots: Registry `HKCU\Software\Valve\Steam\SteamPath` + fallbacks `C:\Program Files (x86)\Steam`, `C:\Program Files\Steam` → expand `<steamUserdata>` across every numeric `<steamUserId>` dir under `<Steam>/userdata/`.

### Linux Placeholders (`#[cfg(target_os = "linux")]`)
- `<home>` → `$HOME`
- `<xdgData>` → `$XDG_DATA_HOME` or `$HOME/.local/share`
- `<xdgConfig>` → `$XDG_CONFIG_HOME` or `$HOME/.config`
- `<osUserName>` → `$USER`
- Steam roots: `$HOME/.local/share/Steam`, `$HOME/.steam/steam`, `$HOME/.var/app/com.valvesoftware.Steam/.local/share/Steam` → expand `<steamUserdata>` across `<Steam>/userdata/<steamUserId>`.

### macOS Placeholders (`#[cfg(target_os = "macos")]`)
- `<home>` → `$HOME`
- `<xdgData>` / macOS app support → `$HOME/Library/Application Support`
- `<xdgConfig>` → `$HOME/Library/Preferences`
- `<osUserName>` → `$USER`
- Steam roots: `$HOME/Library/Application Support/Steam` → expand `<steamUserdata>` across `<Steam>/userdata/<steamUserId>`.

### Wildcard Expansion (All OSes)
- Normalize `<storeUserId>` and `<userId>` to `*`.
- Expand wildcard segments against **existing** filesystem paths using `glob` (or targeted directory iteration), deduplicating canonicalized results.
- Return only resolved paths that currently exist on disk.

---

## 5. `GameDiscoveryService` (`discovery/service.rs`)

When `discover_games` runs:
1. Load `AppSettings`, `GamesStore` (`games.json`), and `CompactManifest`.
2. Build `OsPathContext` once.
3. Index existing `games.json` entries by `id` (and fallback lowercase `name`).
4. **Override Protection:** If an existing game has `is_custom_game == true || is_user_customized == true`:
   - **NEVER** overwrite `save_paths` or `process_names`.
   - Only backfill `steam_app_id` if currently `None` and manifest provides one.
   - Always keep the game in the library.
5. **Existing Auto-Detected Games (Pruning Rule):**
   - Re-resolve manifest paths on disk.
   - Keep if **either** at least one resolved live save path exists on disk **OR** at least one `.zip` backup exists under `<backup_root>/<sanitized_game_name>/`.
   - Prune only if **neither** live saves **nor** backups exist.
6. **New Manifest Games:**
   - Add only if at least one resolved save path exists on disk.
   - Initialize with `active_profile: "Default"`, `profiles: vec!["Default"]`, `is_custom_game: false`, `is_user_customized: false`.
7. Sort games alphabetically by `name` (case-insensitive), persist `games.json` atomically, and return `Vec<GameEntry>`.

---

## 6. 5-Tier `CoverArtService` (`covers/service.rs`)

Async, non-blocking, **never blocks app startup** (frontend invokes `resolve_cover_art(gameId)` lazily per visible game):

1. **Custom Cover:** If `game.custom_cover_path` is `Some(p)` and exists on disk → return `Some(p)`.
2. **Local Disk Cache:** Check `<AppConfigDir>/cache/covers/<sanitized_id>.jpg`. If exists → return it.
3. **Local Steam Cache:** If `game.steam_app_id` is `Some(app_id)`, check `<SteamRoot>/appcache/librarycache/<app_id>_header.jpg` (and `<app_id>/header.jpg` for newer Steam layouts) across discovered Steam roots. If found → return it.
4. **Online Fetch (with Session-Miss Short-Circuit):**
   - Check `Arc<Mutex<HashSet<String>>>` session-miss set in `AppState`. If `game.id` is already recorded as missed this session → return `None` immediately.
   - If `steam_app_id` is `None`, query Steam Store search API once (`https://store.steampowered.com/api/storesearch/?term=<urlencoded_name>&l=english&cc=US`, 8s timeout) to find best matching `app_id`.
   - Download `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/<app_id>/header.jpg` (fallback: `https://cdn.cloudflare.steamstatic.com/steam/apps/<app_id>/header.jpg`).
   - Atomically write to `<AppConfigDir>/cache/covers/<sanitized_id>.jpg` and return the cached path.
   - On any network/404 failure: insert `game.id` into session-miss set and return `None`.
5. **Fallback:** Returning `None` tells the React UI to render the clean Prism dark-gradient hero/card fallback with zero broken-image icons.

---

## 7. Required Unit Tests

1. `manifest`: gzip decompression of embedded `manifest.json.gz` yields > 1,000 games (or verified compacted schema); filtering rejects registry-only entries and overly broad roots (`<winDocuments>`, `<home>`).
2. `path_resolver`: expands `<winDocuments>`, `<xdgData>`, `<home>`, `<steamUserdata>`, and `<storeUserId>` wildcard against a `TempDir` mock filesystem.
3. `service`:
   - Custom / user-customized game retains manual `save_paths` & `process_names` across discovery merge while backfilling `steam_app_id`.
   - Auto-detected game with missing live saves is **kept** if a `.zip` backup exists, and **pruned** if neither live saves nor backups exist.
4. `covers`: returns custom cover first, then disk cache, and short-circuits repeated misses via the session-miss set without HTTP calls.

---

## 8. Verification Gates (Definition of Done)

1. `src-tauri/resources/manifest.json.gz` is committed and loads cleanly offline.
2. `cd src-tauri && cargo clippy --all-targets -- -D warnings` exits 0.
3. `cd src-tauri && cargo test` passes all M0 + M2 tests.
4. Update M2 checkboxes in `ROADMAP.md`.
