use tauri::State;

use crate::error::{AppError, AppResult};
use crate::models::{GameEntry, ManifestUpdateResult};
use crate::AppState;

#[tauri::command]
pub async fn discover_games(_state: State<'_, AppState>) -> AppResult<Vec<GameEntry>> {
    Err(AppError::NotImplemented(
        "discover_games will be implemented in M2.".into(),
    ))
}

#[tauri::command]
pub async fn update_manifest(_state: State<'_, AppState>) -> AppResult<ManifestUpdateResult> {
    Err(AppError::NotImplemented(
        "update_manifest will be implemented in M2.".into(),
    ))
}

#[tauri::command]
pub async fn resolve_cover_art(
    _state: State<'_, AppState>,
    _game_id: String,
) -> AppResult<Option<String>> {
    Err(AppError::NotImplemented(
        "resolve_cover_art will be implemented in M2.".into(),
    ))
}
