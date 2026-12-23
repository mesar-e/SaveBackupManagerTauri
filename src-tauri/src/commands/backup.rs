use tauri::ipc::Channel;
use tauri::State;

use crate::error::{AppError, AppResult};
use crate::models::{BackupPrecheckResult, ProgressEvent, SandboxRestoreResult, SnapshotInfo};
use crate::AppState;

#[tauri::command]
pub async fn precheck_backup(
    _state: State<'_, AppState>,
    _game_id: String,
    _profile_name: String,
) -> AppResult<BackupPrecheckResult> {
    Err(AppError::NotImplemented(
        "precheck_backup will be implemented in M1.".into(),
    ))
}

#[tauri::command]
pub async fn create_backup(
    _state: State<'_, AppState>,
    _game_id: String,
    _profile_name: String,
    _note: Option<String>,
    _force_duplicate: bool,
    _operation_id: String,
    _on_progress: Channel<ProgressEvent>,
) -> AppResult<SnapshotInfo> {
    Err(AppError::NotImplemented(
        "create_backup will be implemented in M1.".into(),
    ))
}

#[tauri::command]
pub fn cancel_operation(_state: State<'_, AppState>, _operation_id: String) -> AppResult<()> {
    Err(AppError::NotImplemented(
        "cancel_operation will be implemented in M1.".into(),
    ))
}

#[tauri::command]
pub async fn list_snapshots(
    _state: State<'_, AppState>,
    _game_id: String,
    _profile_name: String,
) -> AppResult<Vec<SnapshotInfo>> {
    Err(AppError::NotImplemented(
        "list_snapshots will be implemented in M1.".into(),
    ))
}

#[tauri::command]
pub async fn update_snapshot_note(
    _state: State<'_, AppState>,
    _zip_path: String,
    _note: Option<String>,
) -> AppResult<SnapshotInfo> {
    Err(AppError::NotImplemented(
        "update_snapshot_note will be implemented in M1.".into(),
    ))
}

#[tauri::command]
pub async fn delete_snapshot(_state: State<'_, AppState>, _zip_path: String) -> AppResult<()> {
    Err(AppError::NotImplemented(
        "delete_snapshot will be implemented in M1.".into(),
    ))
}

#[tauri::command]
pub async fn restore_snapshot(
    _state: State<'_, AppState>,
    _game_id: String,
    _zip_path: String,
    _operation_id: String,
    _on_progress: Channel<ProgressEvent>,
) -> AppResult<()> {
    Err(AppError::NotImplemented(
        "restore_snapshot will be implemented in M1.".into(),
    ))
}

#[tauri::command]
pub async fn restore_to_sandbox(
    _state: State<'_, AppState>,
    _game_id: String,
    _zip_path: String,
    _operation_id: String,
    _on_progress: Channel<ProgressEvent>,
) -> AppResult<SandboxRestoreResult> {
    Err(AppError::NotImplemented(
        "restore_to_sandbox will be implemented in M1.".into(),
    ))
}
