import { FolderPlus } from "lucide-react";
import { EmptyState } from "./components/common/EmptyState";
import { ToastViewport } from "./components/common/ToastViewport";
import { GameDetailView } from "./components/detail/GameDetailView";
import { GameCardGrid } from "./components/library/GameCardGrid";
import { SheetToolbar } from "./components/shell/SheetToolbar";
import { SidebarRail } from "./components/shell/SidebarRail";
import { WindowChrome } from "./components/shell/WindowChrome";
import { useAppState } from "./hooks/useAppState";

export function App() {
  const app = useAppState();
  const layoutMode = app.settings?.layoutMode ?? "MasterDetail";

  const showGrid = layoutMode === "CardGrid" && !app.gridDrillInId;

  return (
    <WindowChrome
      os={app.os}
      layoutMode={layoutMode}
      sidebarCollapsed={app.sidebarCollapsed}
    >
      {layoutMode === "MasterDetail" ? (
        <SidebarRail
          games={app.filteredGames}
          totalCount={app.games.length}
          selectedGameId={app.selectedGameId}
          searchQuery={app.searchQuery}
          covers={app.covers}
          collapsed={app.sidebarCollapsed}
          isDiscovering={app.isDiscovering}
          onToggleCollapse={app.handleToggleSidebar}
          onSearchChange={app.setSearchQuery}
          onSelectGame={(id) => app.setSelectedGameId(id)}
          onAddGame={() => app.setGameEditor({ mode: "add", game: null })}
          onRefresh={() => void app.handleRefreshLibrary()}
          onOpenSettings={() => app.setSettingsOpen(true)}
        />
      ) : null}

      <main className="sheet solid">
        <SheetToolbar
          os={app.os}
          layoutMode={layoutMode}
          showBackToGrid={layoutMode === "CardGrid" && Boolean(app.gridDrillInId)}
          searchQuery={app.searchQuery}
          totalGames={app.games.length}
          selectedGameName={app.selectedGame?.name ?? null}
          isDiscovering={app.isDiscovering}
          onBackToGrid={() => app.setGridDrillInId(null)}
          onSearchChange={app.setSearchQuery}
          onChangeLayout={app.handleChangeLayout}
          onAddGame={() => app.setGameEditor({ mode: "add", game: null })}
          onRefresh={() => void app.handleRefreshLibrary()}
          onOpenSettings={() => app.setSettingsOpen(true)}
        />

        <div className="sheet__body">
          {showGrid ? (
            <GameCardGrid
              games={app.filteredGames}
              totalCount={app.games.length}
              searchQuery={app.searchQuery}
              covers={app.covers}
              busyGameId={app.busyGameId}
              onSelectGame={(id) => app.setGridDrillInId(id)}
              onQuickBackup={(game) => void app.runBackupFlow(game, null)}
              onAddGame={() => app.setGameEditor({ mode: "add", game: null })}
              onClearSearch={() => app.setSearchQuery("")}
            />
          ) : app.selectedGame ? (
            <GameDetailView
              game={app.selectedGame}
              coverUrl={app.covers[app.selectedGame.id]}
              snapshots={app.snapshots}
              loadingSnapshots={app.loadingSnapshots}
              note={app.backupNote}
              onNoteChange={app.setBackupNote}
              busy={app.busyGameId === app.selectedGame.id}
              progress={app.progress}
              progressLabel={app.progressLabel}
              onCancelOperation={app.handleCancelOperation}
              onOpenFolder={app.handleOpenFolder}
              onEditGame={(game) => app.setGameEditor({ mode: "edit", game })}
              onRemoveGame={(game) => app.setConfirmState({ kind: "removeGame", game })}
              onSelectProfile={(p) => void app.handleSelectProfile(p)}
              onCreateProfile={app.handleCreateProfile}
              onBackup={() =>
                void app.runBackupFlow(app.selectedGame!, app.backupNote || null)
              }
              onRestore={(snapshot) =>
                app.setConfirmState({
                  kind: "restore",
                  game: app.selectedGame!,
                  snapshot,
                })
              }
              onSandboxRestore={(snapshot) =>
                void app.handleSandboxRestore(app.selectedGame!, snapshot)
              }
              onEditSnapshotNote={app.handleEditSnapshotNote}
              onDeleteSnapshot={(snapshot) =>
                app.setConfirmState({ kind: "deleteSnapshot", snapshot })
              }
            />
          ) : (
            <EmptyState
              icon={<FolderPlus size={20} />}
              title="Select or add a game"
              description="Choose a game from the sidebar to manage its profiles and snapshots, or add a custom game."
              action={
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => app.setGameEditor({ mode: "add", game: null })}
                >
                  Add Custom Game
                </button>
              }
            />
          )}
        </div>
      </main>

      <ToastViewport toasts={app.toasts} onDismiss={app.dismissToast} />
    </WindowChrome>
  );
}
