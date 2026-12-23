import {
  DEFAULT_ACCENT_HEX,
  DEFAULT_MANIFEST_URL,
  type AppSettings,
  type BackupPrecheckResult,
  type GameEntry,
  type ManifestUpdateResult,
  type ProgressEvent,
  type SandboxRestoreResult,
  type SnapshotInfo,
} from "../types/ipc";

export interface MockIpcState {
  settings: AppSettings;
  games: GameEntry[];
  snapshots: Record<string, SnapshotInfo[]>;
  canceledOps: Set<string>;
  lockTriggeredOnce: Set<string>;
  duplicateArmedGames: Set<string>;
}

const DEFAULT_SETTINGS: AppSettings = {
  schemaVersion: 1,
  backupRootPath: "C:\\Users\\Player\\Documents\\GameBackups",
  compressionLevel: "Fastest",
  checkRunningProcesses: true,
  manifestUrl: DEFAULT_MANIFEST_URL,
  lastManifestUpdatedUtc: "2026-12-20T18:30:00Z",
  layoutMode: "MasterDetail",
  themeMode: "dark",
  density: "comfortable",
  accentPreset: "ember",
  customAccentHex: DEFAULT_ACCENT_HEX,
  noBlur: false,
  ambientBackground: "aurora",
};

function sanitizeId(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "game";
}

function makeKey(gameId: string, profileName: string): string {
  return `${gameId}::${profileName}`;
}

function formatTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(
    date.getUTCDate()
  )}_${pad(date.getUTCHours())}-${pad(date.getUTCMinutes())}-${pad(
    date.getUTCSeconds()
  )}`;
}

function createInitialGames(): GameEntry[] {
  return [
    {
      id: "elden-ring",
      name: "ELDEN RING",
      savePaths: ["C:\\Users\\Player\\AppData\\Roaming\\EldenRing\\76561198012345678"],
      processNames: ["eldenring.exe"],
      activeProfile: "Default",
      profiles: ["Default", "Modded", "NG+"],
      isCustomGame: false,
      isUserCustomized: false,
      steamAppId: 1245620,
      customCoverPath: null,
    },
    {
      id: "cyberpunk-2077",
      name: "Cyberpunk 2077",
      savePaths: ["C:\\Users\\Player\\Saved Games\\CD Projekt Red\\Cyberpunk 2077"],
      processNames: ["Cyberpunk2077.exe"],
      activeProfile: "Default",
      profiles: ["Default", "Phantom Liberty"],
      isCustomGame: false,
      isUserCustomized: false,
      steamAppId: 1091500,
      customCoverPath: null,
    },
    {
      id: "baldurs-gate-3",
      name: "Baldur's Gate 3",
      savePaths: [
        "C:\\Users\\Player\\AppData\\Local\\Larian Studios\\Baldur's Gate 3\\PlayerProfiles\\Public\\Savegames",
      ],
      processNames: ["bg3.exe", "bg3_dx11.exe"],
      activeProfile: "Default",
      profiles: ["Default", "Honour Mode"],
      isCustomGame: false,
      isUserCustomized: false,
      steamAppId: 1086940,
      customCoverPath: null,
    },
    {
      id: "hollow-knight",
      name: "Hollow Knight",
      savePaths: ["C:\\Users\\Player\\AppData\\LocalLow\\Team Cherry\\Hollow Knight"],
      processNames: ["hollow_knight.exe"],
      activeProfile: "Default",
      profiles: ["Default"],
      isCustomGame: false,
      isUserCustomized: false,
      steamAppId: 367520,
      customCoverPath: null,
    },
    {
      id: "hades-ii",
      name: "Hades II",
      savePaths: ["C:\\Users\\Player\\Saved Games\\Hades II"],
      processNames: ["Hades2.exe"],
      activeProfile: "Default",
      profiles: ["Default"],
      isCustomGame: false,
      isUserCustomized: false,
      steamAppId: 1145350,
      customCoverPath: null,
    },
    {
      id: "stardew-valley",
      name: "Stardew Valley",
      savePaths: ["C:\\Users\\Player\\AppData\\Roaming\\StardewValley\\Saves"],
      processNames: ["Stardew Valley.exe"],
      activeProfile: "Default",
      profiles: ["Default", "Co-op"],
      isCustomGame: false,
      isUserCustomized: false,
      steamAppId: 413150,
      customCoverPath: null,
    },
    {
      id: "the-witcher-3",
      name: "The Witcher 3: Wild Hunt",
      savePaths: ["C:\\Users\\Player\\Documents\\The Witcher 3\\gamesaves"],
      processNames: ["witcher3.exe"],
      activeProfile: "Default",
      profiles: ["Default", "Death March"],
      isCustomGame: false,
      isUserCustomized: false,
      steamAppId: 292030,
      customCoverPath: null,
    },
    {
      id: "celeste",
      name: "Celeste",
      savePaths: ["C:\\Program Files (x86)\\Steam\\steamapps\\common\\Celeste\\Saves"],
      processNames: ["Celeste.exe"],
      activeProfile: "Default",
      profiles: ["Default"],
      isCustomGame: false,
      isUserCustomized: false,
      steamAppId: 504230,
      customCoverPath: null,
    },
    {
      id: "skyrim-modpack",
      name: "Skyrim SE (Modded)",
      savePaths: [
        "C:\\Users\\Player\\Documents\\My Games\\Skyrim Special Edition\\Saves",
        "C:\\Modding\\MO2\\profiles\\Default",
      ],
      processNames: ["SkyrimSE.exe", "skse64_loader.exe"],
      activeProfile: "Default",
      profiles: ["Default"],
      isCustomGame: true,
      isUserCustomized: true,
      steamAppId: 489830,
      customCoverPath: null,
    },
  ];
}

function createSnapshot(
  game: GameEntry,
  profileName: string,
  snapshotId: string,
  createdAtUtc: string,
  note: string | null,
  fileCount: number,
  uncompressedBytes: number,
  compressedBytes: number,
  hash: string,
  isPreRestore = false
): SnapshotInfo {
  const safeName = game.name.replace(/[<>:"/\\|?*]+/g, "_");
  const suffix = isPreRestore ? `${snapshotId}_pre-restore` : snapshotId;
  return {
    zipPath: `${DEFAULT_SETTINGS.backupRootPath}\\${safeName}\\${profileName}\\${suffix}.zip`,
    compressedBytes,
    metadata: {
      schemaVersion: 1,
      snapshotId: suffix,
      gameId: game.id,
      gameName: game.name,
      profileName,
      createdAtUtc,
      contentHash: hash,
      fileCount,
      uncompressedBytes,
      note,
      isPreRestore,
      slots: game.savePaths.map((originalPath, index) => ({
        index,
        originalPath,
      })),
    },
  };
}

function createInitialSnapshots(games: GameEntry[]): Record<string, SnapshotInfo[]> {
  const byId = new Map(games.map((g) => [g.id, g]));
  const elden = byId.get("elden-ring")!;
  const cp = byId.get("cyberpunk-2077")!;
  const bg3 = byId.get("baldurs-gate-3")!;
  const hk = byId.get("hollow-knight")!;
  const hades = byId.get("hades-ii")!;
  const stardew = byId.get("stardew-valley")!;
  const witcher = byId.get("the-witcher-3")!;
  const skyrim = byId.get("skyrim-modpack")!;

  return {
    [makeKey("elden-ring", "Default")]: [
      createSnapshot(
        elden,
        "Default",
        "2026-12-22_14-12-09",
        "2026-12-22T14:12:09Z",
        "Before Malenia fight — level 142 Dex/Arc",
        3,
        29_360_128,
        8_912_896,
        "a7c1f9e340b81d220c9a5e63f4b2a19d8c7e6f504132231405968778695a4b3c"
      ),
      createSnapshot(
        elden,
        "Default",
        "2026-12-21_22-45-31",
        "2026-12-21T22:45:31Z",
        "Pre-restore safety backup",
        3,
        29_360_128,
        8_840_211,
        "9f2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f809",
        true
      ),
      createSnapshot(
        elden,
        "Default",
        "2026-12-20_19-08-44",
        "2026-12-20T19:08:44Z",
        "Haligtree Canopy grace unlocked",
        3,
        29_360_128,
        8_712_400,
        "7e6d5c4b3a291807f6e5d4c3b2a1908f7e6d5c4b3a291807f6e5d4c3b2a1908f"
      ),
      createSnapshot(
        elden,
        "Default",
        "2026-12-18_09-22-17",
        "2026-12-18T09:22:17Z",
        "Entering Shadow of the Erdtree DLC",
        3,
        29_360_128,
        8_620_012,
        "5c4b3a291807f6e5d4c3b2a1908f7e6d5c4b3a291807f6e5d4c3b2a1908f7e6d"
      ),
      createSnapshot(
        elden,
        "Default",
        "2026-12-12_21-15-03",
        "2026-12-12T21:15:03Z",
        null,
        3,
        29_360_128,
        8_410_300,
        "3a291807f6e5d4c3b2a1908f7e6d5c4b3a291807f6e5d4c3b2a1908f7e6d5c4b"
      ),
    ],
    [makeKey("elden-ring", "Modded")]: [
      createSnapshot(
        elden,
        "Modded",
        "2026-12-19_17-33-20",
        "2026-12-19T17:33:20Z",
        "Seamless Co-op v1.8.2 baseline",
        4,
        31_457_280,
        9_437_184,
        "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef"
      ),
    ],
    [makeKey("cyberpunk-2077", "Default")]: [
      createSnapshot(
        cp,
        "Default",
        "2026-12-21_16-40-12",
        "2026-12-21T16:40:12Z",
        "Point of no return — Nocturne Op55N1",
        14,
        68_157_440,
        21_495_808,
        "c0ffee1234567890abcdef1234567890abcdef1234567890abcdef1234567890"
      ),
      createSnapshot(
        cp,
        "Default",
        "2026-12-15_11-05-48",
        "2026-12-15T11:05:48Z",
        "Dogtown gate entry",
        12,
        59_768_832,
        18_874_368,
        "deadbeef1234567890abcdef1234567890abcdef1234567890abcdef12345678"
      ),
    ],
    [makeKey("baldurs-gate-3", "Default")]: [
      createSnapshot(
        bg3,
        "Default",
        "2026-12-22_01-19-55",
        "2026-12-22T01:19:55Z",
        "Act 3 — Lower City arrival",
        24,
        245_366_784,
        92_274_688,
        "b63000111222333444555666777888999aaabbbcccdddeeefff0001112223334"
      ),
    ],
    [makeKey("hollow-knight", "Default")]: [
      createSnapshot(
        hk,
        "Default",
        "2026-12-17_20-02-41",
        "2026-12-17T20:02:41Z",
        "112% completion before Pantheon 5",
        6,
        1_835_008,
        412_672,
        "4400110022003300440055006600770088009900aabbccddeeff001122334455"
      ),
    ],
    [makeKey("hades-ii", "Default")]: [
      createSnapshot(
        hades,
        "Default",
        "2026-12-21_19-55-00",
        "2026-12-21T19:55:00Z",
        "Night 48 — Fear 16 cleared",
        8,
        6_291_456,
        1_945_600,
        "8a7b6c5d4e3f20192837465564738291a0b1c2d3e4f5061728394a5b6c7d8e9f"
      ),
    ],
    [makeKey("stardew-valley", "Default")]: [
      createSnapshot(
        stardew,
        "Default",
        "2026-12-14_18-10-02",
        "2026-12-14T18:10:02Z",
        "Year 3 Spring 1 — Perfection prep",
        10,
        12_582_912,
        2_412_544,
        "57a4d3e11234567890abcdef1234567890abcdef1234567890abcdef12345678"
      ),
    ],
    [makeKey("the-witcher-3", "Default")]: [
      createSnapshot(
        witcher,
        "Default",
        "2026-12-10_23-41-19",
        "2026-12-10T23:41:19Z",
        "Toussaint — Corvo Bianco restored",
        18,
        34_603_008,
        14_680_064,
        "1337beef1234567890abcdef1234567890abcdef1234567890abcdef12345678"
      ),
    ],
    [makeKey("skyrim-modpack", "Default")]: [
      createSnapshot(
        skyrim,
        "Default",
        "2026-12-20_12-00-00",
        "2026-12-20T12:00:00Z",
        "420-mod list stable baseline",
        28,
        118_489_088,
        42_991_616,
        "99887766554433221100ffeeddccbbaa99887766554433221100ffeeddccbbaa"
      ),
    ],
  };
}

let state: MockIpcState = createFreshState();

export function createFreshState(): MockIpcState {
  const games = createInitialGames();
  return {
    settings: { ...DEFAULT_SETTINGS },
    games,
    snapshots: createInitialSnapshots(games),
    canceledOps: new Set(),
    lockTriggeredOnce: new Set(),
    duplicateArmedGames: new Set(["hollow-knight"]),
  };
}

export function resetMockState(): void {
  state = createFreshState();
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findGame(gameId: string): GameEntry {
  const game = state.games.find((g) => g.id === gameId);
  if (!game) {
    throw { code: "NotFound", message: `Game '${gameId}' not found.` };
  }
  return game;
}

function pseudoHash(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const hex = (h >>> 0).toString(16).padStart(8, "0");
  return hex.repeat(8);
}

async function emitProgress(
  operationId: string,
  totalFiles: number,
  totalBytes: number,
  onProgress: (event: ProgressEvent) => void
): Promise<void> {
  const steps = Math.max(1, Math.min(totalFiles, 5));
  for (let i = 1; i <= steps; i++) {
    if (state.canceledOps.has(operationId)) {
      state.canceledOps.delete(operationId);
      throw { code: "Cancelled", message: "Operation cancelled by user." };
    }
    const processedFiles = Math.round((totalFiles * i) / steps);
    const processedBytes = Math.round((totalBytes * i) / steps);
    onProgress({
      operationId,
      processedFiles,
      totalFiles,
      processedBytes,
      totalBytes,
      currentFile: `save_slot_${i}.sav`,
    });
    await delay(55);
  }
}

export const mockIpc = {
  async getSettings(): Promise<AppSettings> {
    return clone(state.settings);
  },

  async saveSettings(settings: AppSettings): Promise<AppSettings> {
    state.settings = clone(settings);
    return clone(state.settings);
  },

  async getGames(): Promise<GameEntry[]> {
    return clone(state.games).sort((a, b) => a.name.localeCompare(b.name));
  },

  async upsertGame(game: GameEntry): Promise<GameEntry> {
    const id = game.id?.trim() ? game.id.trim() : sanitizeId(game.name);
    const profiles = game.profiles.includes("Default")
      ? [...game.profiles]
      : ["Default", ...game.profiles];
    const normalized: GameEntry = {
      ...clone(game),
      id,
      profiles,
      activeProfile: profiles.includes(game.activeProfile)
        ? game.activeProfile
        : "Default",
    };
    const idx = state.games.findIndex((g) => g.id === id);
    if (idx >= 0) {
      state.games[idx] = normalized;
    } else {
      state.games.push(normalized);
    }
    return clone(normalized);
  },

  async removeGame(gameId: string): Promise<void> {
    state.games = state.games.filter((g) => g.id !== gameId);
  },

  async createProfile(gameId: string, profileName: string): Promise<GameEntry> {
    const game = findGame(gameId);
    const trimmed = profileName.trim();
    if (!trimmed) {
      throw { code: "InvalidInput", message: "Profile name cannot be empty." };
    }
    if (!game.profiles.includes(trimmed)) {
      game.profiles.push(trimmed);
    }
    game.activeProfile = trimmed;
    return clone(game);
  },

  async setActiveProfile(gameId: string, profileName: string): Promise<GameEntry> {
    const game = findGame(gameId);
    if (!game.profiles.includes(profileName)) {
      throw { code: "NotFound", message: `Profile '${profileName}' not found.` };
    }
    game.activeProfile = profileName;
    return clone(game);
  },

  async openFolder(_path: string): Promise<void> {
    // No-op in browser preview mode.
  },

  async revealInFolder(_path: string): Promise<void> {
    // No-op in browser preview mode.
  },

  async precheckBackup(
    gameId: string,
    profileName: string
  ): Promise<BackupPrecheckResult> {
    const game = findGame(gameId);
    if (game.savePaths.length === 0) {
      return {
        status: "NoSaveFiles",
        contentHash: null,
        latestSnapshotId: null,
        lockReport: null,
      };
    }

    // Deterministic LockWarning trigger on Baldur's Gate 3 (clears after first trigger so Retry works).
    if (
      state.settings.checkRunningProcesses &&
      gameId === "baldurs-gate-3" &&
      !state.lockTriggeredOnce.has(gameId)
    ) {
      state.lockTriggeredOnce.add(gameId);
      return {
        status: "Locked",
        contentHash: null,
        latestSnapshotId: null,
        lockReport: {
          runningProcesses: ["bg3_dx11.exe"],
          lockedFiles: [
            "PlayerProfiles\\Public\\Savegames\\Story\\AutoSave_04.lsv",
          ],
        },
      };
    }

    const list = state.snapshots[makeKey(gameId, profileName)] ?? [];
    const latest = list[0];

    // Deterministic DuplicateDetected trigger on Hollow Knight (until backed up).
    if (latest && state.duplicateArmedGames.has(gameId)) {
      return {
        status: "DuplicateDetected",
        contentHash: latest.metadata.contentHash,
        latestSnapshotId: latest.metadata.snapshotId,
        lockReport: null,
      };
    }

    return {
      status: "Ready",
      contentHash: pseudoHash(`${gameId}-${profileName}-${Date.now()}`),
      latestSnapshotId: latest?.metadata.snapshotId ?? null,
      lockReport: null,
    };
  },

  async createBackup(
    gameId: string,
    profileName: string,
    note: string | null,
    forceDuplicate: boolean,
    operationId: string,
    onProgress: (event: ProgressEvent) => void
  ): Promise<SnapshotInfo> {
    const game = findGame(gameId);
    const key = makeKey(gameId, profileName);
    const list = (state.snapshots[key] ??= []);

    if (!forceDuplicate && state.duplicateArmedGames.has(gameId) && list.length > 0) {
      throw {
        code: "DuplicateBackup",
        message: "Identical save files already exist in the latest snapshot.",
      };
    }

    const fileCount = Math.max(2, game.savePaths.length * 3);
    const uncompressedBytes = 12_582_912 + list.length * 512_000;
    const compressedBytes = Math.round(uncompressedBytes * 0.34);

    await emitProgress(operationId, fileCount, uncompressedBytes, onProgress);

    const now = new Date();
    const snapshot = createSnapshot(
      game,
      profileName,
      formatTimestamp(now),
      now.toISOString(),
      note?.trim() ? note.trim() : null,
      fileCount,
      uncompressedBytes,
      compressedBytes,
      pseudoHash(`${gameId}-${now.toISOString()}`)
    );
    list.unshift(snapshot);
    state.duplicateArmedGames.delete(gameId);
    return clone(snapshot);
  },

  async cancelOperation(operationId: string): Promise<void> {
    state.canceledOps.add(operationId);
  },

  async listSnapshots(
    gameId: string,
    profileName: string
  ): Promise<SnapshotInfo[]> {
    const list = state.snapshots[makeKey(gameId, profileName)] ?? [];
    return clone(list);
  },

  async updateSnapshotNote(
    zipPath: string,
    note: string | null
  ): Promise<SnapshotInfo> {
    for (const list of Object.values(state.snapshots)) {
      const target = list.find((s) => s.zipPath === zipPath);
      if (target) {
        target.metadata.note = note?.trim() ? note.trim() : null;
        return clone(target);
      }
    }
    throw { code: "NotFound", message: `Snapshot '${zipPath}' not found.` };
  },

  async deleteSnapshot(zipPath: string): Promise<void> {
    for (const [key, list] of Object.entries(state.snapshots)) {
      const next = list.filter((s) => s.zipPath !== zipPath);
      if (next.length !== list.length) {
        state.snapshots[key] = next;
        return;
      }
    }
    throw { code: "NotFound", message: `Snapshot '${zipPath}' not found.` };
  },

  async restoreSnapshot(
    gameId: string,
    zipPath: string,
    operationId: string,
    onProgress: (event: ProgressEvent) => void
  ): Promise<void> {
    const game = findGame(gameId);
    const key = makeKey(gameId, game.activeProfile);
    const list = (state.snapshots[key] ??= []);
    const target = list.find((s) => s.zipPath === zipPath);
    if (!target) {
      throw { code: "NotFound", message: "Snapshot archive not found." };
    }

    await emitProgress(
      operationId,
      target.metadata.fileCount,
      target.metadata.uncompressedBytes,
      onProgress
    );

    const now = new Date();
    const safety = createSnapshot(
      game,
      target.metadata.profileName,
      formatTimestamp(now),
      now.toISOString(),
      `Automatic safety backup before restoring ${target.metadata.snapshotId}`,
      target.metadata.fileCount,
      target.metadata.uncompressedBytes,
      target.compressedBytes,
      pseudoHash(`pre-restore-${zipPath}-${now.toISOString()}`),
      true
    );
    list.unshift(safety);
  },

  async restoreToSandbox(
    gameId: string,
    zipPath: string,
    operationId: string,
    onProgress: (event: ProgressEvent) => void
  ): Promise<SandboxRestoreResult> {
    const game = findGame(gameId);
    let target: SnapshotInfo | undefined;
    for (const list of Object.values(state.snapshots)) {
      target = list.find((s) => s.zipPath === zipPath);
      if (target) break;
    }
    if (!target) {
      throw { code: "NotFound", message: "Snapshot archive not found." };
    }

    await emitProgress(
      operationId,
      target.metadata.fileCount,
      target.metadata.uncompressedBytes,
      onProgress
    );

    const safeName = game.name.replace(/[<>:"/\\|?*]+/g, "_");
    return {
      sandboxDir: `${state.settings.backupRootPath}\\_SandboxRestore\\${safeName}`,
      restoredFiles: target.metadata.fileCount,
    };
  },

  async discoverGames(): Promise<GameEntry[]> {
    await delay(140);
    return clone(state.games).sort((a, b) => a.name.localeCompare(b.name));
  },

  async updateManifest(): Promise<ManifestUpdateResult> {
    await delay(220);
    const updatedAtUtc = new Date().toISOString();
    state.settings.lastManifestUpdatedUtc = updatedAtUtc;
    return {
      gameCount: 15842,
      updatedAtUtc,
    };
  },

  async resolveCoverArt(_gameId: string): Promise<string | null> {
    // Browser preview relies on crisp Prism-styled geometric artwork fallback (offline-safe).
    return null;
  },
};
