use tauri::State;

use crate::covers::service as covers_service;
use crate::discovery::{manifest, path_resolver::OsPathContext, service as discovery_service};
use crate::error::{AppError, AppResult};
use crate::models::{GameEntry, ManifestUpdateResult};
use crate::AppState;

#[tauri::command]
pub async fn discover_games(state: State<'_, AppState>) -> AppResult<Vec<GameEntry>> {
    let config = state.config.clone();
    tokio::task::spawn_blocking(move || discovery_service::discover_games(&config))
        .await
        .map_err(|e| AppError::Other(e.to_string()))?
}

#[tauri::command]
pub async fn update_manifest(state: State<'_, AppState>) -> AppResult<ManifestUpdateResult> {
    let mut settings = state.config.load_settings()?;
    let cache_path = state.config.manifest_cache_path();
    let result = manifest::update_manifest(&settings.manifest_url, &cache_path).await?;
    settings.last_manifest_updated_utc = Some(result.updated_at_utc.clone());
    state.config.save_settings(&settings)?;
    Ok(result)
}

#[tauri::command]
pub async fn resolve_cover_art(
    state: State<'_, AppState>,
    game_id: String,
) -> AppResult<Option<String>> {
    let store = state.config.load_games_store()?;
    let Some(game) = store.games.into_iter().find(|g| g.id == game_id) else {
        return Ok(None);
    };
    let covers_dir = state.config.covers_dir();
    let steam_roots = OsPathContext::from_system().steam_roots;
    let resolved =
        covers_service::resolve_cover_art(&game, &covers_dir, &steam_roots, &state.cover_misses)
            .await;
    Ok(resolved)
}
