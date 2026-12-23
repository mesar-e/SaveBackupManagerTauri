use std::collections::{BTreeSet, HashMap};
use std::fs;
use std::io::Read;
use std::path::Path;
use std::time::Duration;

use chrono::Utc;
use flate2::read::GzDecoder;
use serde::{Deserialize, Serialize};

use crate::config::store::{read_json, write_json_atomic};
use crate::error::{AppError, AppResult};
use crate::models::ManifestUpdateResult;

const EMBEDDED_MANIFEST_GZ: &[u8] = include_bytes!("../../resources/manifest.json.gz");

const BROAD_ROOTS: &[&str] = &[
    "<winuserprofile>",
    "<windocuments>",
    "<winappdata>",
    "<winlocalappdata>",
    "<winlocalappdatalow>",
    "<winsavedgames>",
    "<winpublic>",
    "<winprogramdata>",
    "<home>",
    "<xdgdata>",
    "<xdgconfig>",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompactManifest {
    pub schema_version: u32,
    pub games: Vec<ManifestGame>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManifestGame {
    pub id: String,
    pub name: String,
    pub paths_windows: Vec<String>,
    pub paths_linux: Vec<String>,
    pub paths_macos: Vec<String>,
    pub process_names: Vec<String>,
    pub steam_app_id: Option<u32>,
}

pub fn slugify_game_id(name: &str) -> String {
    let mut out = String::with_capacity(name.len());
    let mut prev_dash = false;
    for c in name.chars() {
        if c.is_ascii_alphanumeric() {
            out.push(c.to_ascii_lowercase());
            prev_dash = false;
        } else if !prev_dash && !out.is_empty() {
            out.push('-');
            prev_dash = true;
        }
    }
    let trimmed = out.trim_matches('-').to_string();
    if trimmed.is_empty() {
        "game".to_string()
    } else {
        trimmed
    }
}

pub fn is_broad_root(raw_path: &str) -> bool {
    let normalized = raw_path
        .trim()
        .replace('\\', "/")
        .trim_end_matches('/')
        .to_ascii_lowercase();
    BROAD_ROOTS.contains(&normalized.as_str())
}

fn route_path_by_placeholder(
    raw_path: &str,
    win: &mut BTreeSet<String>,
    linux: &mut BTreeSet<String>,
    mac: &mut BTreeSet<String>,
) {
    let lower = raw_path.to_ascii_lowercase();
    if lower.starts_with("<win") {
        win.insert(raw_path.to_string());
    } else if lower.starts_with("<xdg") {
        linux.insert(raw_path.to_string());
    } else if lower.contains("library/application support") || lower.contains("library/preferences")
    {
        mac.insert(raw_path.to_string());
    } else if lower.starts_with("<home>") {
        linux.insert(raw_path.to_string());
        mac.insert(raw_path.to_string());
    } else if lower.starts_with("<steamuserdata>") || lower.starts_with("<base>") {
        win.insert(raw_path.to_string());
        linux.insert(raw_path.to_string());
        mac.insert(raw_path.to_string());
    } else {
        win.insert(raw_path.to_string());
    }
}

/// Loads cached `<AppConfigDir>/manifest.json` if valid, falling back to embedded `manifest.json.gz`.
pub fn load_manifest(cache_path: &Path) -> AppResult<CompactManifest> {
    if cache_path.exists() {
        if let Ok(cached) = read_json::<CompactManifest>(cache_path) {
            if cached.schema_version == 1 && !cached.games.is_empty() {
                return Ok(cached);
            }
        }
    }
    load_embedded_manifest()
}

pub fn load_embedded_manifest() -> AppResult<CompactManifest> {
    let mut decoder = GzDecoder::new(EMBEDDED_MANIFEST_GZ);
    let mut json = String::new();
    decoder.read_to_string(&mut json)?;
    let manifest: CompactManifest = serde_json::from_str(&json)?;
    Ok(manifest)
}

#[derive(Debug, Deserialize)]
struct RawGameEntry {
    files: Option<HashMap<String, RawFileEntry>>,
    steam: Option<RawSteam>,
    launch: Option<HashMap<String, serde_yaml::Value>>,
}

#[derive(Debug, Deserialize)]
struct RawFileEntry {
    tags: Option<Vec<String>>,
    when: Option<Vec<RawWhen>>,
}

#[derive(Debug, Deserialize)]
struct RawWhen {
    os: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RawSteam {
    id: Option<u32>,
}

/// Parses and compacts a Ludusavi `manifest.yaml` string according to the cross-platform filter rules.
pub fn parse_ludusavi_yaml(yaml_text: &str) -> AppResult<CompactManifest> {
    let raw: HashMap<String, RawGameEntry> = serde_yaml::from_str(yaml_text)
        .map_err(|e| AppError::Other(format!("Failed parsing manifest YAML: {e}")))?;

    let mut games = Vec::with_capacity(raw.len());
    for (name, entry) in raw {
        let Some(files) = entry.files else {
            continue;
        };

        let mut win = BTreeSet::new();
        let mut linux = BTreeSet::new();
        let mut mac = BTreeSet::new();

        for (raw_path, file_meta) in files {
            if is_broad_root(&raw_path) {
                continue;
            }
            if let Some(tags) = file_meta.tags {
                if !tags.is_empty() && !tags.iter().any(|t| t.eq_ignore_ascii_case("save")) {
                    continue;
                }
            }

            let mut explicit_os = false;
            if let Some(when_list) = file_meta.when {
                for w in when_list {
                    if let Some(os) = w.os {
                        explicit_os = true;
                        match os.to_ascii_lowercase().as_str() {
                            "windows" => {
                                win.insert(raw_path.clone());
                            }
                            "linux" => {
                                linux.insert(raw_path.clone());
                            }
                            "mac" => {
                                mac.insert(raw_path.clone());
                            }
                            _ => {}
                        }
                    }
                }
            }

            if !explicit_os {
                route_path_by_placeholder(&raw_path, &mut win, &mut linux, &mut mac);
            }
        }

        if win.is_empty() && linux.is_empty() && mac.is_empty() {
            continue;
        }

        let mut procs = BTreeSet::new();
        if let Some(launch) = entry.launch {
            for launch_path in launch.keys() {
                let normalized = launch_path.replace('\\', "/");
                if let Some(base) = normalized.rsplit('/').next() {
                    if !base.is_empty() && !base.starts_with('<') {
                        procs.insert(base.to_string());
                    }
                }
            }
        }

        games.push(ManifestGame {
            id: slugify_game_id(&name),
            name,
            paths_windows: win.into_iter().collect(),
            paths_linux: linux.into_iter().collect(),
            paths_macos: mac.into_iter().collect(),
            process_names: procs.into_iter().collect(),
            steam_app_id: entry.steam.and_then(|s| s.id),
        });
    }

    games.sort_by_key(|g| g.name.to_lowercase());
    Ok(CompactManifest {
        schema_version: 1,
        games,
    })
}

pub async fn update_manifest(manifest_url: &str, cache_path: &Path) -> AppResult<ManifestUpdateResult> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .user_agent("SaveBackupManagerTauri/1.0")
        .build()
        .map_err(|e| AppError::Other(e.to_string()))?;

    let response = client
        .get(manifest_url)
        .send()
        .await
        .map_err(|e| AppError::Other(format!("Failed fetching manifest: {e}")))?;

    if !response.status().is_success() {
        return Err(AppError::Other(format!(
            "Manifest server returned HTTP {}",
            response.status()
        )));
    }

    let body = response
        .text()
        .await
        .map_err(|e| AppError::Other(format!("Failed reading manifest body: {e}")))?;

    let trimmed = body.trim_start();
    let compact = if trimmed.starts_with('{') {
        if let Ok(parsed) = serde_json::from_str::<CompactManifest>(&body) {
            parsed
        } else {
            parse_ludusavi_yaml(&body)?
        }
    } else {
        parse_ludusavi_yaml(&body)?
    };

    if compact.games.is_empty() {
        return Err(AppError::Other(
            "Fetched manifest contained zero valid game entries.".into(),
        ));
    }

    if let Some(parent) = cache_path.parent() {
        fs::create_dir_all(parent)?;
    }
    write_json_atomic(cache_path, &compact)?;

    Ok(ManifestUpdateResult {
        game_count: compact.games.len(),
        updated_at_utc: Utc::now().to_rfc3339(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn embedded_manifest_loads_thousands_of_games() {
        let manifest = load_embedded_manifest().unwrap();
        assert_eq!(manifest.schema_version, 1);
        assert!(
            manifest.games.len() > 1000,
            "expected > 1000 games, got {}",
            manifest.games.len()
        );
    }

    #[test]
    fn yaml_filter_rejects_registry_only_broad_roots_and_non_save_tags() {
        let sample = r#"
Registry Only Game:
  registry:
    HKEY_CURRENT_USER/Software/Foo: {}
Broad Root Game:
  files:
    "<winDocuments>":
      tags: [save]
    "<home>/":
      tags: [save]
Config Only Game:
  files:
    "<winAppData>/ConfigOnly/settings.ini":
      tags: [config]
Valid Game:
  steam:
    id: 12345
  launch:
    "<base>/valid.exe": {}
  files:
    "<winAppData>/ValidGame/Saves":
      tags: [save]
      when:
        - os: windows
    "<xdgData>/ValidGame/Saves":
      when:
        - os: linux
"#;
        let compact = parse_ludusavi_yaml(sample).unwrap();
        assert_eq!(compact.games.len(), 1);
        let g = &compact.games[0];
        assert_eq!(g.name, "Valid Game");
        assert_eq!(g.steam_app_id, Some(12345));
        assert_eq!(g.paths_windows, vec!["<winAppData>/ValidGame/Saves"]);
        assert_eq!(g.paths_linux, vec!["<xdgData>/ValidGame/Saves"]);
        assert_eq!(g.process_names, vec!["valid.exe"]);
    }
}
