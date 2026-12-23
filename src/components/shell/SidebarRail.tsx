import { useEffect, useRef, useState } from "react";
import {
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import type { GameEntry } from "../../types/ipc";
import { GameListItem } from "../library/GameListItem";

interface SidebarRailProps {
  games: GameEntry[];
  totalCount: number;
  selectedGameId: string | null;
  searchQuery: string;
  covers: Record<string, string | null>;
  collapsed: boolean;
  isDiscovering: boolean;
  onToggleCollapse: () => void;
  onSearchChange: (value: string) => void;
  onSelectGame: (gameId: string) => void;
  onAddGame: () => void;
  onRefresh: () => void;
  onOpenSettings: () => void;
}

export function SidebarRail({
  games,
  totalCount,
  selectedGameId,
  searchQuery,
  covers,
  collapsed,
  isDiscovering,
  onToggleCollapse,
  onSearchChange,
  onSelectGame,
  onAddGame,
  onRefresh,
  onOpenSettings,
}: SidebarRailProps) {
  const navRef = useRef<HTMLDivElement>(null);
  const [moreAbove, setMoreAbove] = useState(false);
  const [moreBelow, setMoreBelow] = useState(false);

  useEffect(() => {
    const el = navRef.current;
    if (!el) return;
    const updateMasks = () => {
      setMoreAbove(el.scrollTop > 4);
      setMoreBelow(el.scrollTop + el.clientHeight < el.scrollHeight - 4);
    };
    updateMasks();
    el.addEventListener("scroll", updateMasks, { passive: true });
    window.addEventListener("resize", updateMasks);
    return () => {
      el.removeEventListener("scroll", updateMasks);
      window.removeEventListener("resize", updateMasks);
    };
  }, [games.length, collapsed]);

  return (
    <aside className="sidebar glass" aria-label="Game library">
      <div className="sidebar__header drag-region" data-tauri-drag-region>
        {!collapsed ? (
          <div className="sidebar__brand">
            <span className="sidebar__logo" aria-hidden="true">
              <ShieldCheck size={14} strokeWidth={2.2} />
            </span>
            <span className="sidebar__title">SaveBackup</span>
          </div>
        ) : null}
        <button
          type="button"
          className="tb-btn no-drag"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={onToggleCollapse}
        >
          {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
        </button>
      </div>

      {!collapsed ? (
        <div className="sidebar__search">
          <div className="search-wrap">
            <span className="search-wrap__icon" aria-hidden="true">
              <Search size={13} />
            </span>
            <input
              type="search"
              className="input"
              aria-label="Filter games"
              placeholder={`Search ${totalCount} games…`}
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
        </div>
      ) : null}

      <div
        ref={navRef}
        className="nav"
        data-more-above={moreAbove ? "" : undefined}
        data-more-below={moreBelow ? "" : undefined}
      >
        {games.map((game) => (
          <GameListItem
            key={game.id}
            game={game}
            coverUrl={covers[game.id]}
            isActive={game.id === selectedGameId}
            collapsed={collapsed}
            onSelect={onSelectGame}
          />
        ))}
        {!collapsed && games.length === 0 ? (
          <div
            style={{
              padding: "20px 10px",
              fontSize: "12px",
              color: "var(--text-tertiary)",
              textAlign: "center",
            }}
          >
            {totalCount === 0 ? "No games found" : "No matching games"}
          </div>
        ) : null}
      </div>

      <div className="sidebar__footer">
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
          <RefreshCw size={14} className={isDiscovering ? "animate-spin" : undefined} />
        </button>
        {!collapsed ? <span className="spacer" /> : null}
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
    </aside>
  );
}
