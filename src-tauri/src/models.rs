use serde::{Deserialize, Serialize};
use std::path::PathBuf;

pub const DEFAULT_MANIFEST_URL: &str =
    "https://raw.githubusercontent.com/mtkennerly/ludusavi-manifest/master/data/manifest.yaml";
pub const DEFAULT_ACCENT_HEX: &str = "#FF6B35";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum CompressionLevel {
    Fastest,
    Optimal,
    NoCompression,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum UiLayoutMode {
    MasterDetail,
    CardGrid,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ThemeMode {
    Dark,
    Light,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DensityMode {
    Comfortable,
    Compact,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AccentPreset {
    Ember,
    Prism,
    Cyan,
    Emerald,
    Amber,
    Rose,
    Graphite,
    Custom,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum AmbientBackground {
    #[default]
    Aurora,
    ShapeGrid,
    ParticleRays,
    MagicRings,
    Off,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub schema_version: u32,
    pub backup_root_path: String,
    pub compression_level: CompressionLevel,
    pub check_running_processes: bool,
    pub manifest_url: String,
    pub last_manifest_updated_utc: Option<String>,
    pub layout_mode: UiLayoutMode,
    pub theme_mode: ThemeMode,
    pub density: DensityMode,
    pub accent_preset: AccentPreset,
    pub custom_accent_hex: String,
    pub no_blur: bool,
    #[serde(default)]
    pub ambient_background: AmbientBackground,
}

impl AppSettings {
    pub fn default_backup_root() -> PathBuf {
        if let Some(user_dirs) = directories::UserDirs::new() {
            if let Some(docs) = user_dirs.document_dir() {
                return docs.join("GameBackups");
            }
            return user_dirs.home_dir().join("GameBackups");
        }
        PathBuf::from("GameBackups")
    }
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            schema_version: 1,
            backup_root_path: Self::default_backup_root().to_string_lossy().into_owned(),
            compression_level: CompressionLevel::Fastest,
            check_running_processes: true,
            manifest_url: DEFAULT_MANIFEST_URL.to_string(),
            last_manifest_updated_utc: None,
            layout_mode: UiLayoutMode::MasterDetail,
            theme_mode: ThemeMode::Dark,
            density: DensityMode::Comfortable,
            accent_preset: AccentPreset::Ember,
            custom_accent_hex: DEFAULT_ACCENT_HEX.to_string(),
            no_blur: false,
            ambient_background: AmbientBackground::default(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameEntry {
    pub id: String,
    pub name: String,
    pub save_paths: Vec<String>,
    pub process_names: Vec<String>,
    pub active_profile: String,
    pub profiles: Vec<String>,
    pub is_custom_game: bool,
    pub is_user_customized: bool,
    pub steam_app_id: Option<u64>,
    pub custom_cover_path: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GamesStore {
    pub schema_version: u32,
    pub games: Vec<GameEntry>,
}

impl Default for GamesStore {
    fn default() -> Self {
        Self {
            schema_version: 1,
            games: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotSlot {
    pub index: usize,
    pub original_path: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotMetadata {
    pub schema_version: u32,
    pub snapshot_id: String,
    pub game_id: String,
    pub game_name: String,
    pub profile_name: String,
    pub created_at_utc: String,
    pub content_hash: String,
    pub file_count: usize,
    pub uncompressed_bytes: u64,
    pub note: Option<String>,
    pub is_pre_restore: bool,
    pub slots: Vec<SnapshotSlot>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotInfo {
    pub zip_path: String,
    pub compressed_bytes: u64,
    pub metadata: SnapshotMetadata,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LockReport {
    pub running_processes: Vec<String>,
    pub locked_files: Vec<String>,
}

impl LockReport {
    pub fn is_locked(&self) -> bool {
        !self.running_processes.is_empty() || !self.locked_files.is_empty()
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum PrecheckStatus {
    Ready,
    DuplicateDetected,
    Locked,
    NoSaveFiles,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupPrecheckResult {
    pub status: PrecheckStatus,
    pub content_hash: Option<String>,
    pub latest_snapshot_id: Option<String>,
    pub lock_report: Option<LockReport>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProgressEvent {
    pub operation_id: String,
    pub processed_files: usize,
    pub total_files: usize,
    pub processed_bytes: u64,
    pub total_bytes: u64,
    pub current_file: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SandboxRestoreResult {
    pub sandbox_dir: String,
    pub restored_files: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManifestUpdateResult {
    pub game_count: usize,
    pub updated_at_utc: String,
}
