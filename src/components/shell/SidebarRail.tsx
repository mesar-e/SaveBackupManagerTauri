import { useEffect, useRef, useState } from "react";
import {
  PanelLeftClose,
  PanelLeftOpen,
  Search,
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
  onToggleCollapse: () => void;
  onSearchChange: (value: string) => void;
  onSelectGame: (gameId: string) => void;
}

export function SidebarRail({
  games,
  totalCount,
  selectedGameId,
  searchQuery,
  covers,
  collapsed,
  onToggleCollapse,
  onSearchChange,
  onSelectGame,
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
    <aside className="library-rail" aria-label="Game library">
      <div className="library-rail__top">
        {!collapsed ? (
          <div className="search-wrap" style={{ flex: 1, minWidth: 0 }}>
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
        ) : null}

        <button
          type="button"
          className="tb-btn"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={onToggleCollapse}
        >
          {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
        </button>
      </div>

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
    </aside>
  );
}
