import type { GameEntry } from "../../types/ipc";
import { CoverArt } from "./CoverArt";

interface GameListItemProps {
  game: GameEntry;
  coverUrl: string | null | undefined;
  isActive: boolean;
  collapsed: boolean;
  onSelect: (gameId: string) => void;
}

export function GameListItem({
  game,
  coverUrl,
  isActive,
  collapsed,
  onSelect,
}: GameListItemProps) {
  return (
    <button
      type="button"
      className={`game-item ${isActive ? "is-active" : ""}`}
      aria-current={isActive ? "true" : undefined}
      title={collapsed ? game.name : undefined}
      onClick={() => onSelect(game.id)}
    >
      <CoverArt
        name={game.name}
        seed={game.id}
        src={coverUrl}
        className="cover-thumb"
      />
      {!collapsed ? (
        <span className="game-item__text">
          <span className="game-item__name" style={{ display: "block" }}>
            {game.name}
          </span>
          <span className="game-item__sub" style={{ display: "block" }}>
            {game.activeProfile}
            {game.profiles.length > 1 ? ` · ${game.profiles.length} profiles` : ""}
          </span>
        </span>
      ) : null}
    </button>
  );
}
