use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};

use directories::ProjectDirs;
use serde::de::DeserializeOwned;
use serde::Serialize;

use crate::error::AppResult;
use crate::models::{AppSettings, GameEntry, GamesStore};

const SETTINGS_FILE: &str = "settings.json";
const GAMES_FILE: &str = "games.json";

#[derive(Debug, Clone)]
pub struct ConfigStore {
    root_dir: PathBuf,
}

impl ConfigStore {
    pub fn new(root_dir: PathBuf) -> Self {
        Self { root_dir }
    }

    pub fn default_config_dir() -> PathBuf {
        if let Some(proj) = ProjectDirs::from("com", "SaveBackupManager", "SaveBackupManagerTauri")
        {
            return proj.config_dir().to_path_buf();
        }
        if let Some(user) = directories::UserDirs::new() {
            return user.home_dir().join(".config").join("SaveBackupManagerTauri");
        }
        std::env::temp_dir().join("SaveBackupManagerTauri")
    }

    pub fn from_system() -> Self {
        Self::new(Self::default_config_dir())
    }

    pub fn root_dir(&self) -> &Path {
        &self.root_dir
    }

    pub fn settings_path(&self) -> PathBuf {
        self.root_dir.join(SETTINGS_FILE)
    }

    pub fn games_path(&self) -> PathBuf {
        self.root_dir.join(GAMES_FILE)
    }

    pub fn covers_dir(&self) -> PathBuf {
        self.root_dir.join("cache").join("covers")
    }

    pub fn manifest_cache_path(&self) -> PathBuf {
        self.root_dir.join("manifest.json")
    }

    pub fn load_settings(&self) -> AppResult<AppSettings> {
        let path = self.settings_path();
        if !path.exists() {
            let defaults = AppSettings::default();
            self.save_settings(&defaults)?;
            return Ok(defaults);
        }
        match read_json::<AppSettings>(&path) {
            Ok(settings) => Ok(settings),
            Err(_) => {
                let defaults = AppSettings::default();
                self.save_settings(&defaults)?;
                Ok(defaults)
            }
        }
    }

    pub fn save_settings(&self, settings: &AppSettings) -> AppResult<()> {
        write_json_atomic(&self.settings_path(), settings)
    }

    pub fn load_games_store(&self) -> AppResult<GamesStore> {
        let path = self.games_path();
        if !path.exists() {
            return Ok(GamesStore::default());
        }
        match read_json::<GamesStore>(&path) {
            Ok(store) => Ok(store),
            Err(_) => Ok(GamesStore::default()),
        }
    }

    pub fn save_games_store(&self, store: &GamesStore) -> AppResult<()> {
        write_json_atomic(&self.games_path(), store)
    }

    pub fn get_games(&self) -> AppResult<Vec<GameEntry>> {
        let mut games = self.load_games_store()?.games;
        games.sort_by_key(|a| a.name.to_lowercase());
        Ok(games)
    }

    pub fn upsert_game(&self, mut game: GameEntry) -> AppResult<GameEntry> {
        let mut store = self.load_games_store()?;
        if !game.profiles.iter().any(|p| p == "Default") {
            game.profiles.insert(0, "Default".to_string());
        }
        if !game.profiles.iter().any(|p| p == &game.active_profile) {
            game.active_profile = "Default".to_string();
        }
        if let Some(existing) = store.games.iter_mut().find(|g| g.id == game.id) {
            *existing = game.clone();
        } else {
            store.games.push(game.clone());
        }
        self.save_games_store(&store)?;
        Ok(game)
    }

    pub fn remove_game(&self, game_id: &str) -> AppResult<()> {
        let mut store = self.load_games_store()?;
        store.games.retain(|g| g.id != game_id);
        self.save_games_store(&store)?;
        Ok(())
    }
}

pub fn read_json<T: DeserializeOwned>(path: &Path) -> AppResult<T> {
    let raw = fs::read_to_string(path)?;
    let parsed = serde_json::from_str::<T>(&raw)?;
    Ok(parsed)
}

pub fn write_bytes_atomic(path: &Path, bytes: &[u8]) -> AppResult<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }

    let tmp_name = format!(
        "{}.tmp",
        path.file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("config.json")
    );
    let tmp_path = path.with_file_name(tmp_name);

    let write_res = (|| -> std::io::Result<()> {
        let mut file = File::create(&tmp_path)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        Ok(())
    })();

    if let Err(err) = write_res {
        let _ = fs::remove_file(&tmp_path);
        return Err(err.into());
    }

    // Rename atomically; on Windows fallback if destination exists and rename fails.
    if let Err(err) = fs::rename(&tmp_path, path) {
        #[cfg(windows)]
        {
            if path.exists() {
                let _ = fs::remove_file(path);
                if let Err(retry_err) = fs::rename(&tmp_path, path) {
                    let _ = fs::remove_file(&tmp_path);
                    return Err(retry_err.into());
                }
                return Ok(());
            }
        }
        let _ = fs::remove_file(&tmp_path);
        return Err(err.into());
    }

    Ok(())
}

pub fn write_json_atomic<T: Serialize>(path: &Path, value: &T) -> AppResult<()> {
    let bytes = serde_json::to_vec_pretty(value)?;
    write_bytes_atomic(path, &bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{AccentPreset, CompressionLevel, DensityMode, ThemeMode, UiLayoutMode};
    use tempfile::TempDir;

    #[test]
    fn settings_round_trip_and_default_creation() {
        let dir = TempDir::new().unwrap();
        let store = ConfigStore::new(dir.path().to_path_buf());

        let defaults = store.load_settings().unwrap();
        assert_eq!(defaults.schema_version, 1);
        assert_eq!(defaults.accent_preset, AccentPreset::Ember);
        assert_eq!(defaults.custom_accent_hex, "#FF6B35");
        assert!(store.settings_path().exists());

        let mut updated = defaults;
        updated.theme_mode = ThemeMode::Light;
        updated.density = DensityMode::Compact;
        updated.layout_mode = UiLayoutMode::CardGrid;
        updated.compression_level = CompressionLevel::Optimal;
        updated.no_blur = true;

        store.save_settings(&updated).unwrap();
        let reloaded = store.load_settings().unwrap();
        assert_eq!(reloaded, updated);
    }

    #[test]
    fn games_upsert_and_remove_without_tmp_leftovers() {
        let dir = TempDir::new().unwrap();
        let store = ConfigStore::new(dir.path().to_path_buf());

        let entry = GameEntry {
            id: "elden-ring".into(),
            name: "Elden Ring".into(),
            save_paths: vec!["/saves/er".into()],
            process_names: vec!["eldenring.exe".into()],
            active_profile: "Modded".into(),
            profiles: vec!["Modded".into()],
            is_custom_game: true,
            is_user_customized: true,
            steam_app_id: Some(1245620),
            custom_cover_path: None,
        };

        let saved = store.upsert_game(entry).unwrap();
        assert!(saved.profiles.contains(&"Default".to_string()));
        assert_eq!(store.get_games().unwrap().len(), 1);

        // No leftover .tmp files
        let entries: Vec<_> = fs::read_dir(dir.path())
            .unwrap()
            .filter_map(|e| e.ok())
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .collect();
        assert!(!entries.iter().any(|n| n.ends_with(".tmp")));

        store.remove_game("elden-ring").unwrap();
        assert!(store.get_games().unwrap().is_empty());
    }

    #[test]
    fn settings_deserializes_legacy_json_without_ambient_background() {
        let legacy = r##"{
            "schemaVersion": 1,
            "backupRootPath": "C:\\Backups",
            "compressionLevel": "Fastest",
            "checkRunningProcesses": true,
            "manifestUrl": "https://example.com/manifest.yaml",
            "lastManifestUpdatedUtc": null,
            "layoutMode": "MasterDetail",
            "themeMode": "dark",
            "density": "comfortable",
            "accentPreset": "ember",
            "customAccentHex": "#FF6B35",
            "noBlur": false
        }"##;
        let parsed: AppSettings = serde_json::from_str(legacy).unwrap();
        assert_eq!(parsed.ambient_background, crate::models::AmbientBackground::Aurora);
    }
}
