use std::collections::{HashMap, HashSet};
use std::path::Path;

use walkdir::WalkDir;

use crate::config::store::ConfigStore;
use crate::discovery::manifest::{load_manifest, CompactManifest, ManifestGame};
use crate::discovery::path_resolver::{strip_verbatim_str, OsPathContext};
use crate::engine::sanitizer::sanitize_name;
use crate::error::AppResult;
use crate::models::{GameEntry, GamesStore};

fn has_backups_on_disk(backup_root: &Path, game_name: &str) -> bool {
    let dir = backup_root.join(sanitize_name(game_name));
    if !dir.is_dir() {
        return false;
    }
    WalkDir::new(dir)
        .max_depth(2)
        .follow_links(false)
        .into_iter()
        .flatten()
        .any(|e| {
            e.file_type().is_file()
                && e.path()
                    .extension()
                    .and_then(|ext| ext.to_str())
                    .map(|ext| ext.eq_ignore_ascii_case("zip"))
                    .unwrap_or(false)
        })
}

pub fn merge_manifest_games(
    existing_games: Vec<GameEntry>,
    manifest: &CompactManifest,
    ctx: &OsPathContext,
    backup_root: &Path,
) -> Vec<GameEntry> {
    let mut by_id: HashMap<String, ManifestGame> = HashMap::with_capacity(manifest.games.len());
    let mut by_name: HashMap<String, ManifestGame> = HashMap::with_capacity(manifest.games.len());
    for mg in &manifest.games {
        by_id.insert(mg.id.clone(), mg.clone());
        by_name.insert(mg.name.to_lowercase(), mg.clone());
    }

    let mut result: Vec<GameEntry> = Vec::new();
    let mut matched_manifest_ids: HashSet<String> = HashSet::new();

    // 1. Reconcile existing games in games.json
    for mut game in existing_games {
        // Normalize any legacy Windows verbatim prefixes (\\?\C:\...) stored in games.json.
        game.save_paths = game
            .save_paths
            .into_iter()
            .map(|p| strip_verbatim_str(&p))
            .collect();

        let matched = by_id
            .get(&game.id)
            .or_else(|| by_name.get(&game.name.to_lowercase()));
        if let Some(mg) = matched {
            matched_manifest_ids.insert(mg.id.clone());
        }

        // Override protection: NEVER overwrite save_paths or process_names for custom/user-customized games.
        if game.is_custom_game || game.is_user_customized {
            if game.steam_app_id.is_none() {
                if let Some(mg) = matched {
                    game.steam_app_id = mg.steam_app_id.map(u64::from);
                }
            }
            result.push(game);
            continue;
        }

        // Existing auto-detected game: keep if live saves exist OR backups exist on disk.
        let resolved_paths = matched
            .map(|mg| ctx.resolve_game_paths(mg))
            .unwrap_or_default();
        let has_live = !resolved_paths.is_empty();
        let has_backup = has_backups_on_disk(backup_root, &game.name);

        if has_live || has_backup {
            if has_live {
                game.save_paths = resolved_paths;
            }
            if let Some(mg) = matched {
                if game.steam_app_id.is_none() {
                    game.steam_app_id = mg.steam_app_id.map(u64::from);
                }
                if !mg.process_names.is_empty() {
                    game.process_names = mg.process_names.clone();
                }
            }
            result.push(game);
        }
    }

    // 2. Add newly discovered manifest games that have live save files on disk
    for mg in &manifest.games {
        if matched_manifest_ids.contains(&mg.id) {
            continue;
        }
        let resolved_paths = ctx.resolve_game_paths(mg);
        if resolved_paths.is_empty() {
            continue;
        }
        result.push(GameEntry {
            id: mg.id.clone(),
            name: mg.name.clone(),
            save_paths: resolved_paths,
            process_names: mg.process_names.clone(),
            active_profile: "Default".to_string(),
            profiles: vec!["Default".to_string()],
            is_custom_game: false,
            is_user_customized: false,
            steam_app_id: mg.steam_app_id.map(u64::from),
            custom_cover_path: None,
        });
    }

    result.sort_by_key(|g| g.name.to_lowercase());
    result
}

pub fn discover_games(config: &ConfigStore) -> AppResult<Vec<GameEntry>> {
    let settings = config.load_settings()?;
    let store = config.load_games_store()?;
    let manifest = load_manifest(&config.manifest_cache_path())?;
    let ctx = OsPathContext::from_system();
    let backup_root = Path::new(&settings.backup_root_path);

    let merged = merge_manifest_games(store.games, &manifest, &ctx, backup_root);
    config.save_games_store(&GamesStore {
        schema_version: 1,
        games: merged.clone(),
    })?;
    Ok(merged)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::discovery::path_resolver::TargetOs;
    use std::fs;
    use tempfile::TempDir;

    #[test]
    fn protects_custom_overrides_and_applies_live_or_backup_pruning() {
        let tmp = TempDir::new().unwrap();
        let docs = tmp.path().join("Documents");
        let backups = tmp.path().join("Backups");
        let manifest_live = docs.join("CustomGame/ManifestSaves");
        let new_live = docs.join("NewGame/Saves");
        fs::create_dir_all(&manifest_live).unwrap();
        fs::create_dir_all(&new_live).unwrap();

        // Create a backup archive for BackupOnlyGame (whose live saves are gone)
        let backup_only_dir = backups.join("BackupOnlyGame/Default");
        fs::create_dir_all(&backup_only_dir).unwrap();
        fs::write(backup_only_dir.join("2026-12-01_10-00-00.zip"), b"zip").unwrap();

        let manifest = CompactManifest {
            schema_version: 1,
            games: vec![
                ManifestGame {
                    id: "custom-game".into(),
                    name: "CustomGame".into(),
                    paths_windows: vec!["<winDocuments>/CustomGame/ManifestSaves".into()],
                    paths_linux: vec![],
                    paths_macos: vec![],
                    process_names: vec!["manifest.exe".into()],
                    steam_app_id: Some(777),
                },
                ManifestGame {
                    id: "backup-only".into(),
                    name: "BackupOnlyGame".into(),
                    paths_windows: vec!["<winDocuments>/BackupOnlyGame/Missing".into()],
                    paths_linux: vec![],
                    paths_macos: vec![],
                    process_names: vec![],
                    steam_app_id: None,
                },
                ManifestGame {
                    id: "stale-game".into(),
                    name: "StaleGame".into(),
                    paths_windows: vec!["<winDocuments>/StaleGame/Missing".into()],
                    paths_linux: vec![],
                    paths_macos: vec![],
                    process_names: vec![],
                    steam_app_id: None,
                },
                ManifestGame {
                    id: "new-game".into(),
                    name: "NewGame".into(),
                    paths_windows: vec!["<winDocuments>/NewGame/Saves".into()],
                    paths_linux: vec![],
                    paths_macos: vec![],
                    process_names: vec!["newgame.exe".into()],
                    steam_app_id: Some(999),
                },
            ],
        };

        let existing = vec![
            GameEntry {
                id: "custom-game".into(),
                name: "CustomGame".into(),
                save_paths: vec!["/manual/override".into()],
                process_names: vec!["manual.exe".into()],
                active_profile: "Modded".into(),
                profiles: vec!["Default".into(), "Modded".into()],
                is_custom_game: false,
                is_user_customized: true,
                steam_app_id: None,
                custom_cover_path: None,
            },
            GameEntry {
                id: "backup-only".into(),
                name: "BackupOnlyGame".into(),
                save_paths: vec!["/old/path".into()],
                process_names: vec![],
                active_profile: "Default".into(),
                profiles: vec!["Default".into()],
                is_custom_game: false,
                is_user_customized: false,
                steam_app_id: None,
                custom_cover_path: None,
            },
            GameEntry {
                id: "stale-game".into(),
                name: "StaleGame".into(),
                save_paths: vec!["/gone".into()],
                process_names: vec![],
                active_profile: "Default".into(),
                profiles: vec!["Default".into()],
                is_custom_game: false,
                is_user_customized: false,
                steam_app_id: None,
                custom_cover_path: None,
            },
        ];

        let ctx = OsPathContext::for_testing(
            TargetOs::Windows,
            vec![("<winDocuments>".into(), docs.to_string_lossy().into_owned())],
            vec![],
        );

        let merged = merge_manifest_games(existing, &manifest, &ctx, &backups);
        let names: Vec<_> = merged.iter().map(|g| g.name.as_str()).collect();
        assert_eq!(names, vec!["BackupOnlyGame", "CustomGame", "NewGame"]);

        let custom = merged.iter().find(|g| g.id == "custom-game").unwrap();
        assert_eq!(custom.save_paths, vec!["/manual/override"]);
        assert_eq!(custom.process_names, vec!["manual.exe"]);
        assert_eq!(custom.steam_app_id, Some(777));
    }
}
