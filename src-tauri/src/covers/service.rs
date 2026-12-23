use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

use serde::Deserialize;

use crate::config::store::write_bytes_atomic;
use crate::discovery::path_resolver::strip_verbatim_str;
use crate::engine::sanitizer::sanitize_name;
use crate::models::GameEntry;

#[derive(Debug, Deserialize)]
struct SteamSearchResponse {
    items: Option<Vec<SteamSearchItem>>,
}

#[derive(Debug, Deserialize)]
struct SteamSearchItem {
    id: u64,
    name: String,
}

fn url_encode_query(s: &str) -> String {
    let mut out = String::with_capacity(s.len() * 2);
    for byte in s.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            out.push(byte as char);
        } else if byte == b' ' {
            out.push_str("%20");
        } else {
            out.push_str(&format!("%{byte:02X}"));
        }
    }
    out
}

pub fn check_local_cover_tiers(
    game: &GameEntry,
    covers_dir: &Path,
    steam_roots: &[PathBuf],
) -> Option<String> {
    // Tier 1: Custom cover path
    if let Some(ref custom) = game.custom_cover_path {
        let clean = strip_verbatim_str(custom);
        let p = Path::new(&clean);
        if p.is_file() {
            return Some(clean);
        }
    }

    // Tier 2: Disk cache
    let cached = covers_dir.join(format!("{}.jpg", sanitize_name(&game.id)));
    if cached.is_file() {
        return Some(strip_verbatim_str(&cached.to_string_lossy()));
    }

    // Tier 3: Local Steam library cache
    if let Some(app_id) = game.steam_app_id {
        for root in steam_roots {
            let legacy = root
                .join("appcache")
                .join("librarycache")
                .join(format!("{app_id}_header.jpg"));
            if legacy.is_file() {
                return Some(strip_verbatim_str(&legacy.to_string_lossy()));
            }
            let modern = root
                .join("appcache")
                .join("librarycache")
                .join(app_id.to_string())
                .join("header.jpg");
            if modern.is_file() {
                return Some(strip_verbatim_str(&modern.to_string_lossy()));
            }
        }
    }

    None
}

fn is_session_missed(misses: &Mutex<HashSet<String>>, game_id: &str) -> bool {
    misses
        .lock()
        .map(|set| set.contains(game_id))
        .unwrap_or(false)
}

fn record_session_miss(misses: &Mutex<HashSet<String>>, game_id: &str) {
    if let Ok(mut set) = misses.lock() {
        set.insert(game_id.to_string());
    }
}

/// 5-tier non-blocking cover art resolution:
/// 1. Custom cover -> 2. Disk cache -> 3. Steam local cache -> 4. Online Steam API/CDN (session-miss guarded) -> 5. None
pub async fn resolve_cover_art(
    game: &GameEntry,
    covers_dir: &Path,
    steam_roots: &[PathBuf],
    session_misses: &Mutex<HashSet<String>>,
) -> Option<String> {
    if let Some(local) = check_local_cover_tiers(game, covers_dir, steam_roots) {
        return Some(local);
    }

    // Tier 4: Online fetch with session-miss short-circuit
    if is_session_missed(session_misses, &game.id) {
        return None;
    }

    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .user_agent("SaveBackupManagerTauri/1.0")
        .build()
    {
        Ok(c) => c,
        Err(_) => {
            record_session_miss(session_misses, &game.id);
            return None;
        }
    };

    let mut app_id = game.steam_app_id;
    if app_id.is_none() {
        let encoded = url_encode_query(&game.name);
        let search_url =
            format!("https://store.steampowered.com/api/storesearch/?term={encoded}&l=english&cc=US");
        if let Ok(resp) = client.get(&search_url).send().await {
            if resp.status().is_success() {
                if let Ok(parsed) = resp.json::<SteamSearchResponse>().await {
                    if let Some(items) = parsed.items {
                        let lower_name = game.name.to_lowercase();
                        app_id = items
                            .iter()
                            .find(|i| i.name.to_lowercase() == lower_name)
                            .or_else(|| items.first())
                            .map(|i| i.id);
                    }
                }
            }
        }
    }

    let Some(id) = app_id else {
        record_session_miss(session_misses, &game.id);
        return None;
    };

    let urls = [
        format!("https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{id}/header.jpg"),
        format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{id}/header.jpg"),
    ];

    for url in urls {
        if let Ok(resp) = client.get(&url).send().await {
            if resp.status().is_success() {
                if let Ok(bytes) = resp.bytes().await {
                    if bytes.len() > 256 {
                        let cached = covers_dir.join(format!("{}.jpg", sanitize_name(&game.id)));
                        if let Some(parent) = cached.parent() {
                            let _ = fs::create_dir_all(parent);
                        }
                        if write_bytes_atomic(&cached, &bytes).is_ok() {
                            return Some(strip_verbatim_str(&cached.to_string_lossy()));
                        }
                    }
                }
            }
        }
    }

    record_session_miss(session_misses, &game.id);
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn sample_game(custom: Option<String>, steam_app_id: Option<u64>) -> GameEntry {
        GameEntry {
            id: "demo-game".into(),
            name: "Demo Game".into(),
            save_paths: vec![],
            process_names: vec![],
            active_profile: "Default".into(),
            profiles: vec!["Default".into()],
            is_custom_game: false,
            is_user_customized: false,
            steam_app_id,
            custom_cover_path: custom,
        }
    }

    #[test]
    fn resolves_custom_then_cache_then_steam_local() {
        let tmp = TempDir::new().unwrap();
        let covers = tmp.path().join("covers");
        let steam = tmp.path().join("Steam");
        let custom_file = tmp.path().join("custom.png");
        let cached_file = covers.join("demo-game.jpg");
        let steam_header = steam
            .join("appcache")
            .join("librarycache")
            .join("42_header.jpg");

        fs::create_dir_all(&covers).unwrap();
        fs::create_dir_all(steam_header.parent().unwrap()).unwrap();
        fs::write(&custom_file, b"custom").unwrap();
        fs::write(&cached_file, b"cached").unwrap();
        fs::write(&steam_header, b"steam").unwrap();

        let g_custom = sample_game(Some(custom_file.to_string_lossy().into_owned()), Some(42));
        assert_eq!(
            check_local_cover_tiers(&g_custom, &covers, std::slice::from_ref(&steam)),
            Some(custom_file.to_string_lossy().into_owned())
        );

        let g_cache = sample_game(None, Some(42));
        assert_eq!(
            check_local_cover_tiers(&g_cache, &covers, std::slice::from_ref(&steam)),
            Some(cached_file.to_string_lossy().into_owned())
        );

        fs::remove_file(&cached_file).unwrap();
        assert_eq!(
            check_local_cover_tiers(&g_cache, &covers, &[steam]),
            Some(steam_header.to_string_lossy().into_owned())
        );
    }

    #[tokio::test]
    async fn short_circuits_repeated_misses_without_network() {
        let tmp = TempDir::new().unwrap();
        let misses = Mutex::new(HashSet::new());
        record_session_miss(&misses, "demo-game");

        let game = sample_game(None, None);
        let result = resolve_cover_art(&game, tmp.path(), &[], &misses).await;
        assert!(result.is_none());
    }
}
