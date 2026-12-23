use tauri::State;
use tauri_plugin_opener::OpenerExt;

use crate::error::{AppError, AppResult};
use crate::models::{AppSettings, GameEntry};
use crate::AppState;

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> AppResult<AppSettings> {
    state.config.load_settings()
}

#[tauri::command]
pub fn save_settings(state: State<'_, AppState>, settings: AppSettings) -> AppResult<AppSettings> {
    state.config.save_settings(&settings)?;
    Ok(settings)
}

#[tauri::command]
pub fn get_games(state: State<'_, AppState>) -> AppResult<Vec<GameEntry>> {
    state.config.get_games()
}

#[tauri::command]
pub fn upsert_game(state: State<'_, AppState>, mut game: GameEntry) -> AppResult<GameEntry> {
    let trimmed_name = game.name.trim().to_string();
    if trimmed_name.is_empty() {
        return Err(AppError::InvalidInput("Game name cannot be empty.".into()));
    }
    game.name = trimmed_name;
    if game.id.trim().is_empty() {
        game.id = game
            .name
            .to_lowercase()
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
            .collect::<String>()
            .trim_matches('-')
            .to_string();
        if game.id.is_empty() {
            game.id = "game".to_string();
        }
    }
    state.config.upsert_game(game)
}

#[tauri::command]
pub fn remove_game(state: State<'_, AppState>, game_id: String) -> AppResult<()> {
    // Non-destructive: remove from games.json only; leave .zip backups on disk untouched.
    state.config.remove_game(&game_id)
}

#[tauri::command]
pub fn create_profile(
    state: State<'_, AppState>,
    game_id: String,
    profile_name: String,
) -> AppResult<GameEntry> {
    let trimmed = profile_name.trim();
    if trimmed.is_empty() {
        return Err(AppError::InvalidInput(
            "Profile name cannot be empty.".into(),
        ));
    }
    let mut store = state.config.load_games_store()?;
    let game = store
        .games
        .iter_mut()
        .find(|g| g.id == game_id)
        .ok_or_else(|| AppError::NotFound(format!("Game '{game_id}' not found.")))?;
    if !game.profiles.iter().any(|p| p.eq_ignore_ascii_case(trimmed)) {
        game.profiles.push(trimmed.to_string());
    }
    let canonical = game
        .profiles
        .iter()
        .find(|p| p.eq_ignore_ascii_case(trimmed))
        .cloned()
        .unwrap_or_else(|| trimmed.to_string());
    game.active_profile = canonical;
    let result = game.clone();
    state.config.save_games_store(&store)?;
    Ok(result)
}

#[tauri::command]
pub fn set_active_profile(
    state: State<'_, AppState>,
    game_id: String,
    profile_name: String,
) -> AppResult<GameEntry> {
    let mut store = state.config.load_games_store()?;
    let game = store
        .games
        .iter_mut()
        .find(|g| g.id == game_id)
        .ok_or_else(|| AppError::NotFound(format!("Game '{game_id}' not found.")))?;
    if !game.profiles.iter().any(|p| p == &profile_name) {
        return Err(AppError::NotFound(format!(
            "Profile '{profile_name}' not found."
        )));
    }
    game.active_profile = profile_name;
    let result = game.clone();
    state.config.save_games_store(&store)?;
    Ok(result)
}

#[tauri::command]
pub fn open_folder(app: tauri::AppHandle, path: String) -> AppResult<()> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err(AppError::InvalidInput("Path cannot be empty.".into()));
    }
    app.opener()
        .open_path(trimmed, None::<&str>)
        .map_err(|e| AppError::Other(e.to_string()))
}

#[tauri::command]
pub fn reveal_in_folder(app: tauri::AppHandle, path: String) -> AppResult<()> {
    let clean_path = crate::discovery::path_resolver::strip_verbatim_str(path.trim());
    if clean_path.is_empty() {
        return Err(AppError::InvalidInput("Path cannot be empty.".into()));
    }
    let target = std::path::Path::new(&clean_path);
    if !target.exists() {
        return Err(AppError::NotFound(format!(
            "Path does not exist: {clean_path}"
        )));
    }
    app.opener()
        .reveal_item_in_dir(&clean_path)
        .map_err(|e| AppError::Other(e.to_string()))
}

#[cfg(windows)]
#[link(name = "shell32")]
extern "system" {
    fn SHQueryUserNotificationState(pquns: *mut i32) -> i32;
}

/// Returns true when a fullscreen app, D3D/Vulkan/OpenGL game, or presentation mode is active.
#[tauri::command]
pub fn is_fullscreen_app_active() -> bool {
    #[cfg(windows)]
    {
        // QUNS_BUSY = 2, QUNS_RUNNING_D3D_FULL_SCREEN = 3, QUNS_PRESENTATION_MODE = 4
        let mut state: i32 = 0;
        // SAFETY: SHQueryUserNotificationState writes a valid QUERY_USER_NOTIFICATION_STATE i32 into `state`.
        let hr = unsafe { SHQueryUserNotificationState(&mut state) };
        hr == 0 && matches!(state, 2..=4)
    }

    #[cfg(not(windows))]
    {
        false
    }
}
