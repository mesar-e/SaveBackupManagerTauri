use std::path::PathBuf;
use std::sync::Arc;

use tauri::ipc::Channel;
use tauri::State;

use crate::engine::{archive, cancel::OperationGuard, restore};
use crate::error::{AppError, AppResult};
use crate::models::{
    BackupPrecheckResult, GameEntry, ProgressEvent, SandboxRestoreResult, SnapshotInfo,
};
use crate::AppState;

fn find_game(state: &AppState, game_id: &str) -> AppResult<GameEntry> {
    let store = state.config.load_games_store()?;
    store
        .games
        .into_iter()
        .find(|g| g.id == game_id)
        .ok_or_else(|| AppError::NotFound(format!("Game '{game_id}' not found.")))
}

#[tauri::command]
pub async fn precheck_backup(
    state: State<'_, AppState>,
    game_id: String,
    profile_name: String,
) -> AppResult<BackupPrecheckResult> {
    let settings = state.config.load_settings()?;
    let game = find_game(&state, &game_id)?;
    let backup_root = PathBuf::from(settings.backup_root_path);
    let check_procs = settings.check_running_processes;

    tokio::task::spawn_blocking(move || {
        archive::precheck_backup(&backup_root, &game, &profile_name, check_procs)
    })
    .await
    .map_err(|e| AppError::Other(e.to_string()))?
}

#[tauri::command]
pub async fn create_backup(
    state: State<'_, AppState>,
    game_id: String,
    profile_name: String,
    note: Option<String>,
    force_duplicate: bool,
    operation_id: String,
    on_progress: Channel<ProgressEvent>,
) -> AppResult<SnapshotInfo> {
    let settings = state.config.load_settings()?;
    let game = find_game(&state, &game_id)?;
    let backup_root = PathBuf::from(settings.backup_root_path);
    let compression = settings.compression_level;
    let check_procs = settings.check_running_processes;

    let registry = Arc::clone(&state.operations);
    let op_id = operation_id.clone();

    tokio::task::spawn_blocking(move || {
        let guard = OperationGuard::register(&registry, &op_id);
        archive::create_backup_archive(
            &backup_root,
            &game,
            &profile_name,
            note,
            compression,
            false,
            force_duplicate,
            check_procs,
            &op_id,
            &guard.flag,
            |evt| {
                let _ = on_progress.send(evt);
            },
        )
    })
    .await
    .map_err(|e| AppError::Other(e.to_string()))?
}

#[tauri::command]
pub fn cancel_operation(state: State<'_, AppState>, operation_id: String) -> AppResult<()> {
    state.operations.cancel(&operation_id);
    Ok(())
}

#[tauri::command]
pub async fn list_snapshots(
    state: State<'_, AppState>,
    game_id: String,
    profile_name: String,
) -> AppResult<Vec<SnapshotInfo>> {
    let settings = state.config.load_settings()?;
    let game = find_game(&state, &game_id)?;
    let backup_root = PathBuf::from(settings.backup_root_path);

    tokio::task::spawn_blocking(move || archive::list_snapshots(&backup_root, &game.name, &profile_name))
        .await
        .map_err(|e| AppError::Other(e.to_string()))?
}

#[tauri::command]
pub async fn update_snapshot_note(
    state: State<'_, AppState>,
    zip_path: String,
    note: Option<String>,
) -> AppResult<SnapshotInfo> {
    let settings = state.config.load_settings()?;
    let backup_root = PathBuf::from(settings.backup_root_path);
    let path = PathBuf::from(zip_path);
    tokio::task::spawn_blocking(move || archive::update_snapshot_note(&backup_root, &path, note))
        .await
        .map_err(|e| AppError::Other(e.to_string()))?
}

#[tauri::command]
pub async fn delete_snapshot(state: State<'_, AppState>, zip_path: String) -> AppResult<()> {
    let settings = state.config.load_settings()?;
    let backup_root = PathBuf::from(settings.backup_root_path);
    let path = PathBuf::from(zip_path);
    tokio::task::spawn_blocking(move || archive::delete_snapshot(&backup_root, &path))
        .await
        .map_err(|e| AppError::Other(e.to_string()))?
}

#[tauri::command]
pub async fn restore_snapshot(
    state: State<'_, AppState>,
    game_id: String,
    zip_path: String,
    operation_id: String,
    on_progress: Channel<ProgressEvent>,
) -> AppResult<()> {
    let settings = state.config.load_settings()?;
    let game = find_game(&state, &game_id)?;
    let backup_root = PathBuf::from(settings.backup_root_path);
    let compression = settings.compression_level;
    let check_procs = settings.check_running_processes;
    let path = PathBuf::from(zip_path);

    let registry = Arc::clone(&state.operations);
    let op_id = operation_id.clone();

    tokio::task::spawn_blocking(move || {
        let guard = OperationGuard::register(&registry, &op_id);
        restore::restore_snapshot(
            &backup_root,
            &game,
            &path,
            compression,
            check_procs,
            &op_id,
            &guard.flag,
            |evt| {
                let _ = on_progress.send(evt);
            },
        )
    })
    .await
    .map_err(|e| AppError::Other(e.to_string()))?
}

#[tauri::command]
pub async fn restore_to_sandbox(
    state: State<'_, AppState>,
    game_id: String,
    zip_path: String,
    operation_id: String,
    on_progress: Channel<ProgressEvent>,
) -> AppResult<SandboxRestoreResult> {
    let settings = state.config.load_settings()?;
    let game = find_game(&state, &game_id)?;
    let backup_root = PathBuf::from(settings.backup_root_path);
    let path = PathBuf::from(zip_path);

    let registry = Arc::clone(&state.operations);
    let op_id = operation_id.clone();

    tokio::task::spawn_blocking(move || {
        let guard = OperationGuard::register(&registry, &op_id);
        restore::restore_to_sandbox(
            &backup_root,
            &game,
            &path,
            &op_id,
            &guard.flag,
            |evt| {
                let _ = on_progress.send(evt);
            },
        )
    })
    .await
    .map_err(|e| AppError::Other(e.to_string()))?
}
