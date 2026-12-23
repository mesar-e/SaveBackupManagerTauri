import type { CSSProperties, FormEvent } from "react";
import { Archive, X } from "lucide-react";
import type { ProgressEvent } from "../../types/ipc";

interface BackupActionBarProps {
  note: string;
  onNoteChange: (value: string) => void;
  onBackup: () => void;
  busy: boolean;
  progress: ProgressEvent | null;
  progressLabel: string | null;
  onCancel: () => void;
}

export function BackupActionBar({
  note,
  onNoteChange,
  onBackup,
  busy,
  progress,
  progressLabel,
  onCancel,
}: BackupActionBarProps) {
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!busy) onBackup();
  };

  const ratio =
    progress && progress.totalFiles > 0
      ? Math.min(1, Math.max(0, progress.processedFiles / progress.totalFiles))
      : progress
        ? 0.08
        : 0;
  const pct = Math.round(ratio * 100);

  return (
    <form className="backup-bar" onSubmit={handleSubmit}>
      <div className="backup-bar__row">
        <input
          type="text"
          className="input backup-bar__note"
          aria-label="Backup note"
          placeholder="Optional note (e.g. Before Valkyrie Queen)"
          value={note}
          disabled={busy}
          onChange={(e) => onNoteChange(e.target.value)}
        />
        <button
          type="submit"
          className="btn btn--primary"
          disabled={busy}
        >
          <Archive size={14} />
          Back Up Now
        </button>
      </div>

      {busy && progress ? (
        <div className="backup-progress" aria-live="polite">
          <div className="backup-progress__head">
            <span className="truncate">
              {progressLabel ?? "Working"} —{" "}
              <span className="font-mono">{progress.currentFile}</span>
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flex: "none" }}>
              <span className="tnum font-mono">
                {progress.processedFiles}/{progress.totalFiles} ({pct}%)
              </span>
              <button
                type="button"
                className="btn btn--sm btn--ghost"
                onClick={onCancel}
              >
                <X size={12} />
                Cancel
              </button>
            </div>
          </div>
          <div
            className={`progress ${pct < 100 ? "is-active" : ""}`}
            style={{ "--value": ratio } as CSSProperties}
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="progress__fill" />
          </div>
        </div>
      ) : null}
    </form>
  );
}
