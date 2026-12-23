import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  cancelOperation,
  createBackup,
  createProfile,
  deleteSnapshot,
  discoverGames,
  getGames,
  getSettings,
  isTauriRuntime,
  listSnapshots,
  openFolder,
  precheckBackup,
  removeGame,
  resolveCoverArt,
  revealInFolder,
  restoreSnapshot,
  restoreToSandbox,
  saveSettings,
  setActiveProfile,
  updateManifest,
  updateSnapshotNote,
  upsertGame,
} from "../lib/ipc";
import { applyOsAttribute } from "../lib/os";
import { applyTheme } from "../lib/theme";
import {
  isAppError,
  type AppSettings,
  type GameEntry,
  type LockReport,
  type ProgressEvent,
  type SnapshotInfo,
  type UiLayoutMode,
} from "../types/ipc";
import type { ToastItem, ToastTone } from "../components/common/ToastViewport";

export type ConfirmKind =
  | { kind: "duplicate"; game: GameEntry; note: string | null }
  | { kind: "restore"; game: GameEntry; snapshot: SnapshotInfo }
  | { kind: "deleteSnapshot"; snapshot: SnapshotInfo }
  | { kind: "removeGame"; game: GameEntry };

export interface LockWarningState {
  report: LockReport;
  retry: () => void;
}

export interface GameEditorState {
  mode: "add" | "edit";
  game: GameEntry | null;
}

function nextOpId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function useAppState() {
  const [os] = useState(() => applyOsAttribute());
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [games, setGames] = useState<GameEntry[]>([]);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [gridDrillInId, setGridDrillInId] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<SnapshotInfo[]>([]);
  const [loadingSnapshots, setLoadingSnapshots] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [backupNote, setBackupNote] = useState("");
  const [covers, setCovers] = useState<Record<string, string | null>>({});
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [isUpdatingManifest, setIsUpdatingManifest] = useState(false);

  const [busyGameId, setBusyGameId] = useState<string | null>(null);
  const [activeOpId, setActiveOpId] = useState<string | null>(null);
  const [progress, setProgress] = useState<ProgressEvent | null>(null);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmKind | null>(null);
  const [lockWarning, setLockWarning] = useState<LockWarningState | null>(null);
  const [gameEditor, setGameEditor] = useState<GameEditorState | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const requestedCoversRef = useRef<Set<string>>(new Set());

  const pushToast = useCallback(
    (
      tone: ToastTone,
      title: string,
      message?: string,
      action?: { label: string; onAction: () => void }
    ) => {
      const id = nextOpId("toast");
      setToasts((prev) => [
        ...prev.slice(-3),
        {
          id,
          tone,
          title,
          message,
          actionLabel: action?.label,
          onAction: action?.onAction,
        },
      ]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadCoverLazy = useCallback((gameId: string) => {
    if (requestedCoversRef.current.has(gameId)) return;
    requestedCoversRef.current.add(gameId);
    void resolveCoverArt(gameId)
      .then((url) => {
        setCovers((prev) => ({ ...prev, [gameId]: url }));
      })
      .catch(() => {
        setCovers((prev) => ({ ...prev, [gameId]: null }));
      });
  }, []);

  // Initial load: settings -> applyTheme -> games -> non-blocking discoverGames
  useEffect(() => {
    if (!isTauriRuntime()) {
      document.documentElement.dataset.preview = "true";
    }
    let cancelled = false;
    void (async () => {
      try {
        const s = await getSettings();
        if (cancelled) return;
        applyTheme(s);
        setSettings(s);

        const initialGames = await getGames();
        if (cancelled) return;
        setGames(initialGames);
        if (initialGames.length > 0) {
          setSelectedGameId((prev) => prev ?? initialGames[0]!.id);
        }

        // Background auto-discovery (only runs real disk scan in Tauri or returns mock list)
        void discoverGames()
          .then((discovered) => {
            if (cancelled) return;
            setGames(discovered);
            setSelectedGameId((prev) =>
              prev && discovered.some((g) => g.id === prev)
                ? prev
                : discovered[0]?.id ?? null
            );
          })
          .catch(() => {});
      } catch (err) {
        if (!cancelled) {
          pushToast(
            "error",
            "Failed to load library",
            isAppError(err) ? err.message : String(err)
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pushToast]);

  // Lazily resolve covers for loaded games (non-blocking)
  useEffect(() => {
    for (const game of games) {
      loadCoverLazy(game.id);
    }
  }, [games, loadCoverLazy]);

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return games;
    return games.filter((g) => g.name.toLowerCase().includes(q));
  }, [games, searchQuery]);

  const activeLayout: UiLayoutMode = settings?.layoutMode ?? "MasterDetail";

  const activeGameId =
    activeLayout === "CardGrid" ? gridDrillInId : selectedGameId;

  const selectedGame = useMemo(
    () => games.find((g) => g.id === activeGameId) ?? null,
    [games, activeGameId]
  );

  const refreshSnapshots = useCallback(async (game: GameEntry | null) => {
    if (!game) {
      setSnapshots([]);
      return;
    }
    setLoadingSnapshots(true);
    try {
      const list = await listSnapshots(game.id, game.activeProfile);
      setSnapshots(list);
    } catch (err) {
      pushToast(
        "error",
        "Could not read snapshots",
        isAppError(err) ? err.message : String(err)
      );
      setSnapshots([]);
    } finally {
      setLoadingSnapshots(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void refreshSnapshots(selectedGame);
  }, [selectedGame, refreshSnapshots]);

  const handleUpdateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      if (!settings) return;
      const next: AppSettings = { ...settings, ...patch };
      applyTheme(next);
      setSettings(next);
      try {
        await saveSettings(next);
      } catch (err) {
        pushToast(
          "error",
          "Failed to save settings",
          isAppError(err) ? err.message : String(err)
        );
      }
    },
    [settings, pushToast]
  );

  const handleChangeLayout = useCallback(
    (mode: UiLayoutMode) => {
      if (mode === "MasterDetail" && gridDrillInId) {
        setSelectedGameId(gridDrillInId);
      }
      void handleUpdateSettings({ layoutMode: mode });
    },
    [gridDrillInId, handleUpdateSettings]
  );

  const handleToggleSidebar = useCallback(() => {
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    };
    if (
      typeof doc.startViewTransition === "function" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      document.documentElement.classList.add("sidebar-moving");
      const vt = doc.startViewTransition(() => {
        setSidebarCollapsed((prev) => !prev);
      });
      void vt.finished.finally(() => {
        document.documentElement.classList.remove("sidebar-moving");
      });
    } else {
      setSidebarCollapsed((prev) => !prev);
    }
  }, []);

  const handleRefreshLibrary = useCallback(async () => {
    setIsDiscovering(true);
    try {
      const discovered = await discoverGames();
      setGames(discovered);
      if (discovered.length > 0 && !selectedGameId) {
        setSelectedGameId(discovered[0]!.id);
      }
      pushToast(
        "success",
        "Library refreshed",
        `${discovered.length} games available.`
      );
    } catch (err) {
      pushToast(
        "error",
        "Discovery failed",
        isAppError(err) ? err.message : String(err)
      );
    } finally {
      setIsDiscovering(false);
    }
  }, [pushToast, selectedGameId]);

  const handleUpdateManifest = useCallback(async () => {
    setIsUpdatingManifest(true);
    try {
      const res = await updateManifest();
      setSettings((prev) =>
        prev ? { ...prev, lastManifestUpdatedUtc: res.updatedAtUtc } : prev
      );
      pushToast(
        "success",
        "Manifest updated",
        `Loaded ${res.gameCount.toLocaleString()} game definitions.`
      );
    } catch (err) {
      pushToast(
        "error",
        "Manifest update failed",
        isAppError(err) ? err.message : String(err)
      );
    } finally {
      setIsUpdatingManifest(false);
    }
  }, [pushToast]);

  const handleSelectProfile = useCallback(
    async (profileName: string) => {
      if (!selectedGame || selectedGame.activeProfile === profileName) return;
      try {
        const updated = await setActiveProfile(selectedGame.id, profileName);
        setGames((prev) =>
          prev.map((g) => (g.id === updated.id ? updated : g))
        );
      } catch (err) {
        pushToast(
          "error",
          "Failed switching profile",
          isAppError(err) ? err.message : String(err)
        );
      }
    },
    [selectedGame, pushToast]
  );

  const handleCreateProfile = useCallback(
    async (profileName: string) => {
      if (!selectedGame) return;
      try {
        const updated = await createProfile(selectedGame.id, profileName);
        setGames((prev) =>
          prev.map((g) => (g.id === updated.id ? updated : g))
        );
        pushToast("success", "Profile created", `Switched to "${updated.activeProfile}".`);
      } catch (err) {
        pushToast(
          "error",
          "Failed creating profile",
          isAppError(err) ? err.message : String(err)
        );
      }
    },
    [selectedGame, pushToast]
  );

  const executeBackup = useCallback(
    async (game: GameEntry, note: string | null, forceDuplicate: boolean) => {
      const opId = nextOpId("backup");
      setBusyGameId(game.id);
      setActiveOpId(opId);
      setProgressLabel("Backing up");
      setProgress({
        operationId: opId,
        processedFiles: 0,
        totalFiles: 1,
        processedBytes: 0,
        totalBytes: 1,
        currentFile: "Preparing archive…",
      });
      try {
        const snap = await createBackup(
          game.id,
          game.activeProfile,
          note,
          forceDuplicate,
          opId,
          (evt) => setProgress(evt)
        );
        setBackupNote("");
        if (selectedGame?.id === game.id) {
          await refreshSnapshots(game);
        }
        pushToast(
          "success",
          "Backup complete",
          `${game.name} (${snap.metadata.fileCount} files)`
        );
      } catch (err) {
        if (isAppError(err) && err.code === "Locked" && err.lockReport) {
          setLockWarning({
            report: err.lockReport,
            retry: () => void runBackupFlow(game, note),
          });
        } else if (isAppError(err) && err.code === "Cancelled") {
          pushToast("info", "Backup cancelled");
        } else {
          pushToast(
            "error",
            "Backup failed",
            isAppError(err) ? err.message : String(err)
          );
        }
      } finally {
        setBusyGameId(null);
        setActiveOpId(null);
        setProgress(null);
        setProgressLabel(null);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pushToast, refreshSnapshots, selectedGame?.id]
  );

  const runBackupFlow = useCallback(
    async (game: GameEntry, note: string | null) => {
      try {
        const check = await precheckBackup(game.id, game.activeProfile);
        if (check.status === "Locked" && check.lockReport) {
          setLockWarning({
            report: check.lockReport,
            retry: () => void runBackupFlow(game, note),
          });
          return;
        }
        if (check.status === "NoSaveFiles") {
          pushToast(
            "warning",
            "No save files found",
            "Check the configured save folder for this game."
          );
          return;
        }
        if (check.status === "DuplicateDetected") {
          setConfirmState({ kind: "duplicate", game, note });
          return;
        }
        await executeBackup(game, note, false);
      } catch (err) {
        pushToast(
          "error",
          "Precheck failed",
          isAppError(err) ? err.message : String(err)
        );
      }
    },
    [executeBackup, pushToast]
  );

  const executeRestore = useCallback(
    async (game: GameEntry, snapshot: SnapshotInfo) => {
      const opId = nextOpId("restore");
      setBusyGameId(game.id);
      setActiveOpId(opId);
      setProgressLabel("Restoring");
      setProgress({
        operationId: opId,
        processedFiles: 0,
        totalFiles: snapshot.metadata.fileCount || 1,
        processedBytes: 0,
        totalBytes: snapshot.metadata.uncompressedBytes || 1,
        currentFile: "Validating archive…",
      });
      try {
        await restoreSnapshot(game.id, snapshot.zipPath, opId, (evt) =>
          setProgress(evt)
        );
        await refreshSnapshots(game);
        pushToast(
          "success",
          "Save restored",
          `A pre-restore safety backup was saved under ${snapshot.metadata.profileName}.`
        );
      } catch (err) {
        if (isAppError(err) && err.code === "Locked" && err.lockReport) {
          setLockWarning({
            report: err.lockReport,
            retry: () => void executeRestore(game, snapshot),
          });
        } else if (isAppError(err) && err.code === "Cancelled") {
          pushToast("info", "Restore cancelled");
        } else {
          pushToast(
            "error",
            "Restore failed",
            isAppError(err) ? err.message : String(err)
          );
        }
      } finally {
        setBusyGameId(null);
        setActiveOpId(null);
        setProgress(null);
        setProgressLabel(null);
      }
    },
    [pushToast, refreshSnapshots]
  );

  const handleSandboxRestore = useCallback(
    async (game: GameEntry, snapshot: SnapshotInfo) => {
      const opId = nextOpId("sandbox");
      setBusyGameId(game.id);
      setActiveOpId(opId);
      setProgressLabel("Sandbox restore");
      setProgress({
        operationId: opId,
        processedFiles: 0,
        totalFiles: snapshot.metadata.fileCount || 1,
        processedBytes: 0,
        totalBytes: snapshot.metadata.uncompressedBytes || 1,
        currentFile: "Extracting 1:1 copy…",
      });
      try {
        const result = await restoreToSandbox(
          game.id,
          snapshot.zipPath,
          opId,
          (evt) => setProgress(evt)
        );
        pushToast(
          "success",
          "Sandbox restore complete",
          `${result.restoredFiles} files extracted safely.`,
          {
            label: "Open Sandbox Folder",
            onAction: () => {
              void openFolder(result.sandboxDir);
            },
          }
        );
      } catch (err) {
        pushToast(
          "error",
          "Sandbox restore failed",
          isAppError(err) ? err.message : String(err)
        );
      } finally {
        setBusyGameId(null);
        setActiveOpId(null);
        setProgress(null);
        setProgressLabel(null);
      }
    },
    [pushToast]
  );

  const handleEditSnapshotNote = useCallback(
    async (snapshot: SnapshotInfo, note: string | null) => {
      try {
        const updated = await updateSnapshotNote(snapshot.zipPath, note);
        setSnapshots((prev) =>
          prev.map((s) => (s.zipPath === updated.zipPath ? updated : s))
        );
        pushToast("success", "Note updated");
      } catch (err) {
        pushToast(
          "error",
          "Failed updating note",
          isAppError(err) ? err.message : String(err)
        );
      }
    },
    [pushToast]
  );

  const executeDeleteSnapshot = useCallback(
    async (snapshot: SnapshotInfo) => {
      try {
        await deleteSnapshot(snapshot.zipPath);
        setSnapshots((prev) => prev.filter((s) => s.zipPath !== snapshot.zipPath));
        pushToast("success", "Snapshot deleted");
      } catch (err) {
        pushToast(
          "error",
          "Failed deleting snapshot",
          isAppError(err) ? err.message : String(err)
        );
      }
    },
    [pushToast]
  );

  const handleSaveGame = useCallback(
    async (game: GameEntry) => {
      try {
        const saved = await upsertGame(game);
        setGames((prev) => {
          const exists = prev.some((g) => g.id === saved.id);
          const next = exists
            ? prev.map((g) => (g.id === saved.id ? saved : g))
            : [...prev, saved];
          return next.sort((a, b) => a.name.localeCompare(b.name));
        });
        requestedCoversRef.current.delete(saved.id);
        loadCoverLazy(saved.id);
        setSelectedGameId(saved.id);
        if (activeLayout === "CardGrid" && gameEditor?.mode === "edit") {
          setGridDrillInId(saved.id);
        }
        setGameEditor(null);
        pushToast(
          "success",
          gameEditor?.mode === "edit" ? "Game updated" : "Game added",
          saved.name
        );
      } catch (err) {
        pushToast(
          "error",
          "Failed saving game",
          isAppError(err) ? err.message : String(err)
        );
      }
    },
    [activeLayout, gameEditor?.mode, loadCoverLazy, pushToast]
  );

  const executeRemoveGame = useCallback(
    async (game: GameEntry) => {
      try {
        await removeGame(game.id);
        setGames((prev) => {
          const next = prev.filter((g) => g.id !== game.id);
          if (selectedGameId === game.id) {
            setSelectedGameId(next[0]?.id ?? null);
          }
          if (gridDrillInId === game.id) {
            setGridDrillInId(null);
          }
          return next;
        });
        pushToast(
          "info",
          "Game removed from library",
          "Existing .zip backups remain untouched on disk."
        );
      } catch (err) {
        pushToast(
          "error",
          "Failed removing game",
          isAppError(err) ? err.message : String(err)
        );
      }
    },
    [gridDrillInId, pushToast, selectedGameId]
  );

  const handleCancelOperation = useCallback(() => {
    if (activeOpId) {
      void cancelOperation(activeOpId);
    }
  }, [activeOpId]);

  const handleOpenFolder = useCallback(
    (path: string) => {
      void openFolder(path).catch((err) => {
        pushToast(
          "error",
          "Could not open folder",
          isAppError(err) ? err.message : String(err)
        );
      });
    },
    [pushToast]
  );

  const handleRevealInFolder = useCallback(
    (path: string) => {
      void revealInFolder(path)
        .then(() => {
          if (!isTauriRuntime()) {
            pushToast("info", "Reveal in folder (preview)", path);
          }
        })
        .catch((err) => {
          pushToast(
            "error",
            "Could not reveal backup",
            isAppError(err) ? err.message : String(err)
          );
        });
    },
    [pushToast]
  );

  return {
    os,
    settings,
    games,
    filteredGames,
    selectedGame,
    selectedGameId,
    gridDrillInId,
    setSelectedGameId,
    setGridDrillInId,
    snapshots,
    loadingSnapshots,
    searchQuery,
    setSearchQuery,
    sidebarCollapsed,
    handleToggleSidebar,
    backupNote,
    setBackupNote,
    covers,
    isDiscovering,
    isUpdatingManifest,
    busyGameId,
    progress,
    progressLabel,
    toasts,
    dismissToast,
    pushToast,
    confirmState,
    setConfirmState,
    lockWarning,
    setLockWarning,
    gameEditor,
    setGameEditor,
    settingsOpen,
    setSettingsOpen,
    handleUpdateSettings,
    handleChangeLayout,
    handleRefreshLibrary,
    handleUpdateManifest,
    handleSelectProfile,
    handleCreateProfile,
    runBackupFlow,
    executeBackup,
    executeRestore,
    handleSandboxRestore,
    handleEditSnapshotNote,
    executeDeleteSnapshot,
    handleSaveGame,
    executeRemoveGame,
    handleCancelOperation,
    handleOpenFolder,
    handleRevealInFolder,
  };
}
