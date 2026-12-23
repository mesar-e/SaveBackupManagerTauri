import {
  ArrowLeft,
  LayoutGrid,
  Minus,
  PanelLeft,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Square,
  X,
} from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauriRuntime } from "../../lib/ipc";
import type { DetectedOs } from "../../lib/os";
import type { UiLayoutMode } from "../../types/ipc";

interface AppTopBarProps {
  os: DetectedOs;
  layoutMode: UiLayoutMode;
  showBackToGrid: boolean;
  totalGames: number;
  isDiscovering: boolean;
  onBackToGrid: () => void;
  onChangeLayout: (mode: UiLayoutMode) => void;
  onAddGame: () => void;
  onRefresh: () => void;
  onOpenSettings: () => void;
}

export function AppTopBar({
  os,
  layoutMode,
  showBackToGrid,
  totalGames,
  isDiscovering,
  onBackToGrid,
  onChangeLayout,
  onAddGame,
  onRefresh,
  onOpenSettings,
}: AppTopBarProps) {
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
      className={`app-topbar drag-region ${showWindowsCaption ? "app-topbar--win" : ""}`}
      data-tauri-drag-region
    >
      <div className="app-topbar__left">
        <div className="app-brand">
          <span className="app-brand__mark" aria-hidden="true">
            <ShieldCheck size={13} strokeWidth={2.3} />
          </span>
          <span className="app-brand__title">SaveBackupManager</span>
          <span className="app-brand__count tnum">{totalGames}</span>
        </div>

        {showBackToGrid ? (
          <>
            <span className="tb-sep" aria-hidden="true" />
            <button
              type="button"
              className="tb-btn tb-btn--labeled no-drag"
              onClick={onBackToGrid}
            >
              <ArrowLeft size={14} />
              All Games
            </button>
          </>
        ) : null}
      </div>

      <span className="spacer drag-region" data-tauri-drag-region />

      <div className="app-topbar__actions no-drag">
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
