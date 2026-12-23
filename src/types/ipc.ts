export type CompressionLevel = "Fastest" | "Optimal" | "NoCompression";
export type UiLayoutMode = "MasterDetail" | "CardGrid";
export type ThemeMode = "dark" | "light";
export type DensityMode = "comfortable" | "compact";
export type AccentPreset =
  | "ember"
  | "prism"
  | "cyan"
  | "emerald"
  | "amber"
  | "rose"
  | "graphite"
  | "custom";

export type AmbientBackground =
  | "aurora"
  | "shape-grid"
  | "particle-rays"
  | "magic-rings"
  | "off";

export interface AppSettings {
  schemaVersion: number;
  backupRootPath: string;
  compressionLevel: CompressionLevel;
  checkRunningProcesses: boolean;
  manifestUrl: string;
  lastManifestUpdatedUtc: string | null;
  layoutMode: UiLayoutMode;
  themeMode: ThemeMode;
  density: DensityMode;
  accentPreset: AccentPreset;
  customAccentHex: string;
  noBlur: boolean;
  ambientBackground: AmbientBackground;
}

export interface GameEntry {
  id: string;
  name: string;
  savePaths: string[];
  processNames: string[];
  activeProfile: string;
  profiles: string[];
  isCustomGame: boolean;
  isUserCustomized: boolean;
  steamAppId: number | null;
  customCoverPath: string | null;
}

export interface GamesStore {
  schemaVersion: number;
  games: GameEntry[];
}

export interface SnapshotSlot {
  index: number;
  originalPath: string;
}

export interface SnapshotMetadata {
  schemaVersion: number;
  snapshotId: string;
  gameId: string;
  gameName: string;
  profileName: string;
  createdAtUtc: string;
  contentHash: string;
  fileCount: number;
  uncompressedBytes: number;
  note: string | null;
  isPreRestore: boolean;
  slots: SnapshotSlot[];
}

export interface SnapshotInfo {
  zipPath: string;
  compressedBytes: number;
  metadata: SnapshotMetadata;
}

export interface LockReport {
  runningProcesses: string[];
  lockedFiles: string[];
}

export type PrecheckStatus =
  | "Ready"
  | "DuplicateDetected"
  | "Locked"
  | "NoSaveFiles";

export interface BackupPrecheckResult {
  status: PrecheckStatus;
  contentHash: string | null;
  latestSnapshotId: string | null;
  lockReport: LockReport | null;
}

export interface ProgressEvent {
  operationId: string;
  processedFiles: number;
  totalFiles: number;
  processedBytes: number;
  totalBytes: number;
  currentFile: string;
}

export interface SandboxRestoreResult {
  sandboxDir: string;
  restoredFiles: number;
}

export interface ManifestUpdateResult {
  gameCount: number;
  updatedAtUtc: string;
}

export interface AppError {
  code: string;
  message: string;
  lockReport?: LockReport | null;
}

export const DEFAULT_MANIFEST_URL =
  "https://raw.githubusercontent.com/mtkennerly/ludusavi-manifest/master/data/manifest.yaml";

export const DEFAULT_ACCENT_HEX = "#FF6B35";

export function isAppError(err: unknown): err is AppError {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    "message" in err &&
    typeof (err as AppError).code === "string" &&
    typeof (err as AppError).message === "string"
  );
}
