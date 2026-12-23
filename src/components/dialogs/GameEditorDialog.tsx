import { useEffect, useState, type FormEvent } from "react";
import { FolderOpen, Image, Plus, Trash2, X } from "lucide-react";
import type { GameEditorState } from "../../hooks/useAppState";
import { pickCoverImage, pickFolder } from "../../lib/dialogs";
import type { GameEntry } from "../../types/ipc";
import { ModalShell } from "./ModalShell";

interface GameEditorDialogProps {
  state: GameEditorState | null;
  onClose: () => void;
  onSave: (game: GameEntry) => Promise<void>;
}

function slugify(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "custom-game"
  );
}

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((val, idx) => val === b[idx]);
}

export function GameEditorDialog({ state, onClose, onSave }: GameEditorDialogProps) {
  const titleId = "game-editor-title";
  const [name, setName] = useState("");
  const [savePaths, setSavePaths] = useState<string[]>([""]);
  const [processesText, setProcessesText] = useState("");
  const [customCoverPath, setCustomCoverPath] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!state) return;
    if (state.mode === "edit" && state.game) {
      setName(state.game.name);
      setSavePaths(state.game.savePaths.length > 0 ? [...state.game.savePaths] : [""]);
      setProcessesText(state.game.processNames.join(", "));
      setCustomCoverPath(state.game.customCoverPath);
    } else {
      setName("");
      setSavePaths([""]);
      setProcessesText("");
      setCustomCoverPath(null);
    }
    setError(null);
  }, [state]);

  const handleBrowsePath = async (index: number) => {
    const picked = await pickFolder("Select game save folder");
    if (picked) {
      setSavePaths((prev) => prev.map((p, i) => (i === index ? picked : p)));
    }
  };

  const handleBrowseCover = async () => {
    const picked = await pickCoverImage("Select custom cover image");
    if (picked) setCustomCoverPath(picked);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!state || saving) return;

    const trimmedName = name.trim();
    const cleanedPaths = savePaths.map((p) => p.trim()).filter(Boolean);
    const cleanedProcs = processesText
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);

    if (!trimmedName) {
      setError("Game name is required.");
      return;
    }
    if (cleanedPaths.length === 0) {
      setError("Add at least one save folder or file path.");
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const existing = state.game;
      const pathsOrProcsChanged =
        !existing ||
        !arraysEqual(existing.savePaths, cleanedPaths) ||
        !arraysEqual(existing.processNames, cleanedProcs);

      const entry: GameEntry = existing
        ? {
            ...existing,
            name: trimmedName,
            savePaths: cleanedPaths,
            processNames: cleanedProcs,
            customCoverPath: customCoverPath?.trim() ? customCoverPath.trim() : null,
            isUserCustomized: existing.isCustomGame
              ? true
              : existing.isUserCustomized || pathsOrProcsChanged,
          }
        : {
            id: slugify(trimmedName),
            name: trimmedName,
            savePaths: cleanedPaths,
            processNames: cleanedProcs,
            activeProfile: "Default",
            profiles: ["Default"],
            isCustomGame: true,
            isUserCustomized: true,
            steamAppId: null,
            customCoverPath: customCoverPath?.trim() ? customCoverPath.trim() : null,
          };

      await onSave(entry);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell open={Boolean(state)} onClose={onClose} titleId={titleId}>
      <form onSubmit={handleSubmit}>
        <div className="dialog__header">
          <h1 id={titleId} className="dialog__title">
            {state?.mode === "edit" ? "Edit Game" : "Add Custom Game"}
          </h1>
          <button
            type="button"
            className="tb-btn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <div
          className="dialog__body"
          style={{ display: "flex", flexDirection: "column", gap: "14px", maxHeight: "65vh", overflowY: "auto" }}
        >
          {error ? (
            <div className="banner banner--danger" role="alert">
              {error}
            </div>
          ) : null}

          <label className="field">
            <span className="field__label">Game Name</span>
            <input
              type="text"
              className="input"
              placeholder="e.g. Hollow Knight: Silksong"
              value={name}
              autoFocus
              onChange={(e) => setName(e.target.value)}
            />
          </label>

          <div className="field">
            <span className="field__label">Save Paths</span>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {savePaths.map((pathValue, idx) => (
                <div key={idx} style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                  <input
                    type="text"
                    className="input font-mono"
                    aria-label={`Save path ${idx + 1}`}
                    placeholder="Path to save folder or file"
                    value={pathValue}
                    style={{ flex: 1, minWidth: 0 }}
                    onChange={(e) =>
                      setSavePaths((prev) =>
                        prev.map((p, i) => (i === idx ? e.target.value : p))
                      )
                    }
                  />
                  <button
                    type="button"
                    className="tb-btn"
                    title="Browse folder"
                    aria-label={`Browse save path ${idx + 1}`}
                    onClick={() => void handleBrowsePath(idx)}
                  >
                    <FolderOpen size={14} />
                  </button>
                  {savePaths.length > 1 ? (
                    <button
                      type="button"
                      className="tb-btn"
                      title="Remove path"
                      aria-label={`Remove save path ${idx + 1}`}
                      style={{ color: "var(--danger)" }}
                      onClick={() =>
                        setSavePaths((prev) => prev.filter((_, i) => i !== idx))
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  ) : null}
                </div>
              ))}
              <div>
                <button
                  type="button"
                  className="btn btn--sm btn--ghost"
                  onClick={() => setSavePaths((prev) => [...prev, ""])}
                >
                  <Plus size={13} />
                  Add Path
                </button>
              </div>
            </div>
            <span className="field__hint">
              Manual edits mark this game as customized so manifest refreshes never overwrite your paths.
            </span>
          </div>

          <label className="field">
            <span className="field__label">Process Names (optional)</span>
            <input
              type="text"
              className="input font-mono"
              placeholder="eldenring.exe, start_protected_game.exe"
              value={processesText}
              onChange={(e) => setProcessesText(e.target.value)}
            />
            <span className="field__hint">Comma-separated executable names checked before backup/restore.</span>
          </label>

          <div className="field">
            <span className="field__label">Custom Cover Art (optional)</span>
            <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
              <input
                type="text"
                className="input font-mono"
                aria-label="Custom cover path"
                placeholder="Path to .jpg, .png, or .webp image"
                value={customCoverPath ?? ""}
                style={{ flex: 1, minWidth: 0 }}
                onChange={(e) => setCustomCoverPath(e.target.value || null)}
              />
              <button
                type="button"
                className="tb-btn"
                title="Browse image"
                aria-label="Browse cover image"
                onClick={() => void handleBrowseCover()}
              >
                <Image size={14} />
              </button>
              {customCoverPath ? (
                <button
                  type="button"
                  className="btn btn--sm btn--ghost"
                  onClick={() => setCustomCoverPath(null)}
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <div className="dialog__footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {state?.mode === "edit" ? "Save Changes" : "Add Game"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
