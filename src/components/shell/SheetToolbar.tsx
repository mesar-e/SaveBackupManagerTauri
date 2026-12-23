import {
  ArrowLeft,
  LayoutGrid,
  Minus,
  PanelLeft,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Square,
  X,
} from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { DetectedOs } from "../../lib/os";
import { isTauriRuntime } from "../../lib/ipc";
import type { UiLayoutMode } from "../../types/ipc";

interface SheetToolbarProps {
  os: DetectedOs;
  layoutMode: UiLayoutMode;
  showBackToGrid: boolean;
  searchQuery: string;
  totalGames: number;
  selectedGameName: string | null;
  isDiscovering: boolean;
  onBackToGrid: () => void;
  onSearchChange: (value: string) => void;
  onChangeLayout: (mode: UiLayoutMode) => void;
  onAddGame: () => void;
  onRefresh: () => void;
  onOpenSettings: () => void;
}

export function SheetToolbar({
  os,
  layoutMode,
  showBackToGrid,
  searchQuery,
  totalGames,
  selectedGameName,
  isDiscovering,
  onBackToGrid,
  onSearchChange,
  onChangeLayout,
  onAddGame,
  onRefresh,
  onOpenSettings,
}: SheetToolbarProps) {
  const showWindowsCaption = os === "windows";

  const handleMinimize = () => {
    if (isTauriRuntime()) void getCurrentWindow().minimize();
  };
  const handleMaximize = () => {
    if (isTauriRuntime()) void getCurrentWindow().toggleMaximize();
  };
  const handleClose = () => {
    if (isTauriRuntime()) void getCurrentWindow().close();
  };

  return (
    <header
      className={`toolbar drag-region ${showWindowsCaption ? "toolbar--win" : ""}`}
      data-tauri-drag-region
    >
      {layoutMode === "CardGrid" ? (
        showBackToGrid ? (
          <button
            type="button"
            className="tb-btn tb-btn--labeled no-drag"
            onClick={onBackToGrid}
          >
            <ArrowLeft size={14} />
            All Games
          </button>
        ) : (
          <div className="search-wrap toolbar__search no-drag">
            <span className="search-wrap__icon" aria-hidden="true">
              <Search size={13} />
            </span>
            <input
              type="search"
              className="input"
              aria-label="Filter games"
              placeholder={`Search ${totalGames} games…`}
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
            />
            {searchQuery ? (
              <button
                type="button"
                className="search-wrap__clear"
                aria-label="Clear search"
                onClick={() => onSearchChange("")}
              >
                <X size={12} />
              </button>
            ) : null}
          </div>
        )
      ) : (
        <span className="toolbar__meta">
          {selectedGameName ?? "Game Library"}
        </span>
      )}

      <span className="spacer drag-region" data-tauri-drag-region />

      <div className="toolbar__actions no-drag">
        <div
          className="segmented segmented--sm"
          role="group"
          aria-label="Layout mode"
        >
          <button
            type="button"
            className={`segmented__item ${layoutMode === "MasterDetail" ? "on" : ""}`}
            aria-pressed={layoutMode === "MasterDetail"}
            title="Master-detail layout"
            onClick={() => onChangeLayout("MasterDetail")}
          >
            <PanelLeft size={13} />
            List
          </button>
          <button
            type="button"
            className={`segmented__item ${layoutMode === "CardGrid" ? "on" : ""}`}
            aria-pressed={layoutMode === "CardGrid"}
            title="Card grid layout"
            onClick={() => onChangeLayout("CardGrid")}
          >
            <LayoutGrid size={13} />
            Grid
          </button>
        </div>

        {layoutMode === "CardGrid" ? (
          <>
            <span className="tb-sep" aria-hidden="true" />
            <button
              type="button"
              className="tb-btn"
              aria-label="Add custom game"
              title="Add custom game"
              onClick={onAddGame}
            >
              <Plus size={15} />
            </button>
            <button
              type="button"
              className="tb-btn"
              aria-label="Refresh library"
              title="Rescan installed games"
              disabled={isDiscovering}
              onClick={onRefresh}
            >
              <RefreshCw
                size={14}
                className={isDiscovering ? "animate-spin" : undefined}
              />
            </button>
            <button
              type="button"
              className="tb-btn"
              aria-label="Open settings"
              title="Settings"
              onClick={onOpenSettings}
            >
              <Settings size={15} />
            </button>
          </>
        ) : null}
      </div>

      {showWindowsCaption ? (
        <div className="caption no-drag" aria-label="Window controls">
          <button
            type="button"
            className="caption__btn"
            aria-label="Minimize window"
            onClick={handleMinimize}
          >
            <Minus size={13} />
          </button>
          <button
            type="button"
            className="caption__btn"
            aria-label="Maximize or restore window"
            onClick={handleMaximize}
          >
            <Square size={10} />
          </button>
          <button
            type="button"
            className="caption__btn caption__btn--close"
            aria-label="Close window"
            onClick={handleClose}
          >
            <X size={13} />
          </button>
        </div>
      ) : null}
    </header>
  );
}
