pub mod commands;
pub mod config;
pub mod error;
pub mod models;

use std::collections::HashMap;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};

use config::store::ConfigStore;

pub struct AppState {
    pub config: ConfigStore,
    pub cancel_flags: Mutex<HashMap<String, Arc<AtomicBool>>>,
}

impl AppState {
    pub fn new(config: ConfigStore) -> Self {
        Self {
            config,
            cancel_flags: Mutex::new(HashMap::new()),
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let config = ConfigStore::from_system();
    let state = AppState::new(config);

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            commands::config::get_settings,
            commands::config::save_settings,
            commands::config::get_games,
            commands::config::upsert_game,
            commands::config::remove_game,
            commands::config::create_profile,
            commands::config::set_active_profile,
            commands::config::open_folder,
            commands::backup::precheck_backup,
            commands::backup::create_backup,
            commands::backup::cancel_operation,
            commands::backup::list_snapshots,
            commands::backup::update_snapshot_note,
            commands::backup::delete_snapshot,
            commands::backup::restore_snapshot,
            commands::backup::restore_to_sandbox,
            commands::discovery::discover_games,
            commands::discovery::update_manifest,
            commands::discovery::resolve_cover_art,
        ])
        .run(tauri::generate_context!())
        .expect("error while running SaveBackupManager");
}
