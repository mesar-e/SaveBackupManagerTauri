import { FolderOpen, Pencil, Trash2 } from "lucide-react";
import type { GameEntry } from "../../types/ipc";
import { CoverArt } from "../library/CoverArt";

interface HeroHeaderProps {
  game: GameEntry;
  coverUrl: string | null | undefined;
  onOpenFolder: (path: string) => void;
  onEditGame: (game: GameEntry) => void;
  onRemoveGame: (game: GameEntry) => void;
}

export function HeroHeader({
  game,
  coverUrl,
  onOpenFolder,
  onEditGame,
  onRemoveGame,
}: HeroHeaderProps) {
  const primaryPath = game.savePaths[0] ?? "No save path configured";
  const extraCount = Math.max(0, game.savePaths.length - 1);

  return (
    <section className="hero" aria-label={game.name}>
      <div className="hero__bg">
        <CoverArt name={game.name} seed={game.id} src={coverUrl} />
      </div>
      <div className="hero__scrim" aria-hidden="true" />

      <div className="hero__content">
        <div className="hero__title-row">
          <h1 className="hero__title">{game.name}</h1>
          <div className="hero__badges">
            {game.isCustomGame ? (
              <span className="badge badge--outline">Custom</span>
            ) : null}
            {game.isUserCustomized && !game.isCustomGame ? (
              <span className="badge badge--info">Customized</span>
            ) : null}
          </div>
        </div>

        <div className="hero__path-pill">
          <span className="hero__path-text font-mono" title={game.savePaths.join("\n")}>
            {primaryPath}
            {extraCount > 0 ? ` (+${extraCount} more)` : ""}
          </span>
          {game.savePaths[0] ? (
            <button
              type="button"
              className="hero__path-btn"
              title="Open save folder"
              onClick={() => onOpenFolder(primaryPath)}
            >
              <FolderOpen size={12} />
              Open
            </button>
          ) : null}
          <button
            type="button"
            className="hero__path-btn"
            title="Edit game paths and process names"
            onClick={() => onEditGame(game)}
          >
            <Pencil size={12} />
            Edit
          </button>
          <button
            type="button"
            className="hero__path-btn hero__path-btn--danger"
            title="Remove from library (keeps .zip backups)"
            aria-label={`Remove ${game.name} from library`}
            onClick={() => onRemoveGame(game)}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>
    </section>
  );
}
