import { Channel, invoke, convertFileSrc } from "@tauri-apps/api/core";
import type {
  AppSettings,
  BackupPrecheckResult,
  GameEntry,
  ManifestUpdateResult,
  ProgressEvent,
  SandboxRestoreResult,
  SnapshotInfo,
} from "../types/ipc";
import { mockIpc } from "./mockIpc";

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    "__TAURI_INTERNALS__" in window &&
    Boolean((window as unknown as Record<string, unknown>).__TAURI_INTERNALS__)
  );
}

function makeChannel(
  onProgress: (event: ProgressEvent) => void
): Channel<ProgressEvent> {
  const channel = new Channel<ProgressEvent>();
  channel.onmessage = onProgress;
  return channel;
}

export async function getSettings(): Promise<AppSettings> {
  if (!isTauriRuntime()) return mockIpc.getSettings();
  return invoke<AppSettings>("get_settings");
}

export async function saveSettings(settings: AppSettings): Promise<AppSettings> {
  if (!isTauriRuntime()) return mockIpc.saveSettings(settings);
  return invoke<AppSettings>("save_settings", { settings });
}

export async function getGames(): Promise<GameEntry[]> {
  if (!isTauriRuntime()) return mockIpc.getGames();
  return invoke<GameEntry[]>("get_games");
}

export async function upsertGame(game: GameEntry): Promise<GameEntry> {
  if (!isTauriRuntime()) return mockIpc.upsertGame(game);
  return invoke<GameEntry>("upsert_game", { game });
}

export async function removeGame(gameId: string): Promise<void> {
  if (!isTauriRuntime()) return mockIpc.removeGame(gameId);
  return invoke<void>("remove_game", { gameId });
}

export async function createProfile(
  gameId: string,
  profileName: string
): Promise<GameEntry> {
  if (!isTauriRuntime()) return mockIpc.createProfile(gameId, profileName);
  return invoke<GameEntry>("create_profile", { gameId, profileName });
}

export async function setActiveProfile(
  gameId: string,
  profileName: string
): Promise<GameEntry> {
  if (!isTauriRuntime()) return mockIpc.setActiveProfile(gameId, profileName);
  return invoke<GameEntry>("set_active_profile", { gameId, profileName });
}

export async function openFolder(path: string): Promise<void> {
  if (!isTauriRuntime()) return mockIpc.openFolder(path);
  return invoke<void>("open_folder", { path });
}

export async function revealInFolder(path: string): Promise<void> {
  if (!isTauriRuntime()) return mockIpc.revealInFolder(path);
  return invoke<void>("reveal_in_folder", { path });
}

export async function isFullscreenAppActive(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invoke<boolean>("is_fullscreen_app_active").catch(() => false);
}

export async function precheckBackup(
  gameId: string,
  profileName: string
): Promise<BackupPrecheckResult> {
  if (!isTauriRuntime()) return mockIpc.precheckBackup(gameId, profileName);
  return invoke<BackupPrecheckResult>("precheck_backup", {
    gameId,
    profileName,
  });
}

export async function createBackup(
  gameId: string,
  profileName: string,
  note: string | null,
  forceDuplicate: boolean,
  operationId: string,
  onProgress: (event: ProgressEvent) => void
): Promise<SnapshotInfo> {
  if (!isTauriRuntime()) {
    return mockIpc.createBackup(
      gameId,
      profileName,
      note,
      forceDuplicate,
      operationId,
      onProgress
    );
  }
  return invoke<SnapshotInfo>("create_backup", {
    gameId,
    profileName,
    note,
    forceDuplicate,
    operationId,
    onProgress: makeChannel(onProgress),
  });
}

export async function cancelOperation(operationId: string): Promise<void> {
  if (!isTauriRuntime()) return mockIpc.cancelOperation(operationId);
  return invoke<void>("cancel_operation", { operationId });
}

export async function listSnapshots(
  gameId: string,
  profileName: string
): Promise<SnapshotInfo[]> {
  if (!isTauriRuntime()) return mockIpc.listSnapshots(gameId, profileName);
  return invoke<SnapshotInfo[]>("list_snapshots", { gameId, profileName });
}

export async function updateSnapshotNote(
  zipPath: string,
  note: string | null
): Promise<SnapshotInfo> {
  if (!isTauriRuntime()) return mockIpc.updateSnapshotNote(zipPath, note);
  return invoke<SnapshotInfo>("update_snapshot_note", { zipPath, note });
}

export async function deleteSnapshot(zipPath: string): Promise<void> {
  if (!isTauriRuntime()) return mockIpc.deleteSnapshot(zipPath);
  return invoke<void>("delete_snapshot", { zipPath });
}

export async function restoreSnapshot(
  gameId: string,
  zipPath: string,
  operationId: string,
  onProgress: (event: ProgressEvent) => void
): Promise<void> {
  if (!isTauriRuntime()) {
    return mockIpc.restoreSnapshot(gameId, zipPath, operationId, onProgress);
  }
  return invoke<void>("restore_snapshot", {
    gameId,
    zipPath,
    operationId,
    onProgress: makeChannel(onProgress),
  });
}

export async function restoreToSandbox(
  gameId: string,
  zipPath: string,
  operationId: string,
  onProgress: (event: ProgressEvent) => void
): Promise<SandboxRestoreResult> {
  if (!isTauriRuntime()) {
    return mockIpc.restoreToSandbox(gameId, zipPath, operationId, onProgress);
  }
  return invoke<SandboxRestoreResult>("restore_to_sandbox", {
    gameId,
    zipPath,
    operationId,
    onProgress: makeChannel(onProgress),
  });
}

export async function discoverGames(): Promise<GameEntry[]> {
  if (!isTauriRuntime()) return mockIpc.discoverGames();
  return invoke<GameEntry[]>("discover_games");
}

export async function updateManifest(): Promise<ManifestUpdateResult> {
  if (!isTauriRuntime()) return mockIpc.updateManifest();
  return invoke<ManifestUpdateResult>("update_manifest");
}

export function stripVerbatimPrefix(path: string): string {
  if (path.startsWith("\\\\?\\UNC\\")) {
    return `\\\\${path.slice(8)}`;
  }
  if (path.startsWith("\\\\?\\")) {
    return path.slice(4);
  }
  return path;
}

export async function resolveCoverArt(gameId: string): Promise<string | null> {
  if (!isTauriRuntime()) return mockIpc.resolveCoverArt(gameId);
  const pathOrUrl = await invoke<string | null>("resolve_cover_art", { gameId });
  if (!pathOrUrl) return null;
  if (
    pathOrUrl.startsWith("http://") ||
    pathOrUrl.startsWith("https://") ||
    pathOrUrl.startsWith("data:") ||
    pathOrUrl.startsWith("asset:")
  ) {
    return pathOrUrl;
  }
  return convertFileSrc(stripVerbatimPrefix(pathOrUrl));
}
