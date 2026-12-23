import { Archive, FolderPlus, Layers, SearchX } from "lucide-react";
import type { GameEntry } from "../../types/ipc";
import { CoverArt } from "./CoverArt";
import { EmptyState } from "../common/EmptyState";

interface GameCardGridProps {
  games: GameEntry[];
  totalCount: number;
  searchQuery: string;
  covers: Record<string, string | null>;
  onSelectGame: (gameId: string) => void;
  onQuickBackup: (game: GameEntry) => void;
  onAddGame: () => void;
  onClearSearch: () => void;
  busyGameId: string | null;
}

export function GameCardGrid({
  games,
  totalCount,
  searchQuery,
  covers,
  onSelectGame,
  onQuickBackup,
  onAddGame,
  onClearSearch,
  busyGameId,
}: GameCardGridProps) {
  if (totalCount === 0) {
    return (
      <EmptyState
        icon={<FolderPlus size={20} />}
        title="No games detected yet"
        description="Refresh the library to scan known save locations, or add a custom game manually."
        action={
          <button type="button" className="btn btn--primary" onClick={onAddGame}>
            Add Custom Game
          </button>
        }
      />
    );
  }

  if (games.length === 0) {
    return (
      <EmptyState
        icon={<SearchX size={20} />}
        title="No matching games"
        description={`No games in your library match "${searchQuery}".`}
        action={
          <button type="button" className="btn" onClick={onClearSearch}>
            Clear Search
          </button>
        }
      />
    );
  }

  return (
    <div className="grid-wrap">
      <div className="grid-head">
        <div>
          <h1>Your Games</h1>
          <div className="grid-head__sub tnum">
            {games.length === totalCount
              ? `${totalCount} games ready to back up`
              : `${games.length} of ${totalCount} games`}
          </div>
        </div>
      </div>

      <div className="game-grid">
        {games.map((game) => (
          <article key={game.id} className="game-card">
            <div
              className="game-card__media"
              role="button"
              tabIndex={0}
              aria-label={`Open ${game.name}`}
              onClick={() => onSelectGame(game.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectGame(game.id);
                }
              }}
            >
              <CoverArt
                name={game.name}
                seed={game.id}
                src={covers[game.id]}
              />
              <div className="game-card__scrim" />
            </div>

            <div className="game-card__body">
              <div className="game-card__top">
                <div
                  className="game-card__title"
                  title={game.name}
                  onClick={() => onSelectGame(game.id)}
                >
                  {game.name}
                </div>
                {game.isCustomGame ? (
                  <span className="badge badge--outline">Custom</span>
                ) : null}
              </div>

              <div className="game-card__meta">
                <span className="badge badge--accent">
                  <Layers size={11} />
                  {game.activeProfile}
                </span>
                <button
                  type="button"
                  className="btn btn--sm"
                  disabled={busyGameId === game.id}
                  onClick={() => onQuickBackup(game)}
                >
                  <Archive size={12} />
                  Back Up
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
