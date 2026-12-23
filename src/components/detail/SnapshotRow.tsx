import { useState, type FormEvent } from "react";
import {
  Check,
  FlaskConical,
  FolderOpen,
  Pencil,
  RotateCcw,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { formatBytes, formatRelativeTime, formatTimestamp } from "../../lib/format";
import type { SnapshotInfo } from "../../types/ipc";

interface SnapshotRowProps {
  snapshot: SnapshotInfo;
  isLatest?: boolean;
  disabled: boolean;
  onRevealInFolder: (snapshot: SnapshotInfo) => void;
  onRestore: (snapshot: SnapshotInfo) => void;
  onSandboxRestore: (snapshot: SnapshotInfo) => void;
  onEditNote: (snapshot: SnapshotInfo, note: string | null) => Promise<void>;
  onDelete: (snapshot: SnapshotInfo) => void;
}

export function SnapshotRow({
  snapshot,
  isLatest = false,
  disabled,
  onRevealInFolder,
  onRestore,
  onSandboxRestore,
  onEditNote,
  onDelete,
}: SnapshotRowProps) {
  const { metadata } = snapshot;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(metadata.note ?? "");
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await onEditNote(snapshot, draft.trim() ? draft.trim() : null);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={`snap-row ${isLatest ? "is-latest" : ""} ${editing ? "is-editing" : ""}`}
      role="listitem"
    >
      <div className="snap-row__marker" aria-hidden="true">
        <span
          className={`snap-row__dot ${
            metadata.isPreRestore
              ? "snap-row__dot--warn"
              : isLatest
                ? "snap-row__dot--accent"
                : ""
          }`}
        />
      </div>

      <div className="snap-row__time">
        <span className="snap-row__ts font-mono tnum">
          {formatTimestamp(metadata.createdAtUtc)}
        </span>
        <span className="snap-row__rel tnum">
          {formatRelativeTime(metadata.createdAtUtc)}
        </span>
      </div>

      <div className="snap-row__note">
        {metadata.isPreRestore ? (
          <span className="badge badge--warning" style={{ flex: "none" }}>
            <ShieldAlert size={11} />
            Pre-restore
          </span>
        ) : null}

        {editing ? (
          <form
            onSubmit={handleSave}
            style={{ display: "flex", alignItems: "center", gap: "6px", flex: 1, minWidth: 0 }}
          >
            <input
              type="text"
              className="input"
              aria-label="Edit snapshot note"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              autoFocus
              style={{ height: "26px", flex: 1, minWidth: 0 }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setEditing(false);
                  setDraft(metadata.note ?? "");
                }
              }}
            />
            <button
              type="submit"
              className="tb-btn"
              aria-label="Save note"
              disabled={saving}
              style={{ width: "26px", height: "26px" }}
            >
              <Check size={13} />
            </button>
            <button
              type="button"
              className="tb-btn"
              aria-label="Cancel note edit"
              onClick={() => {
                setEditing(false);
                setDraft(metadata.note ?? "");
              }}
              style={{ width: "26px", height: "26px" }}
            >
              <X size={13} />
            </button>
          </form>
        ) : metadata.note ? (
          <span className="snap-row__note-text" title={metadata.note}>
            {metadata.note}
          </span>
        ) : (
          <span className="snap-row__note-empty">No note</span>
        )}
      </div>

      <div className="snap-row__meta-group">
        <div className="snap-row__stats">
          <span className="snap-row__num snap-row__files tnum">
            {metadata.fileCount} {metadata.fileCount === 1 ? "file" : "files"}
          </span>
          <span className="snap-row__num font-mono tnum">
            {formatBytes(snapshot.compressedBytes)}
          </span>
        </div>

        {!editing ? (
          <div className="snap-row__actions" role="group" aria-label="Snapshot actions">
            <button
              type="button"
              className="tb-btn"
              aria-label="Reveal backup in folder"
              title="Reveal backup archive in folder"
              disabled={disabled}
              onClick={() => onRevealInFolder(snapshot)}
            >
              <FolderOpen size={13} />
            </button>
            <button
              type="button"
              className="tb-btn"
              aria-label="Restore snapshot"
              title="Restore snapshot (clean-replace with pre-restore safety backup)"
              disabled={disabled}
              onClick={() => onRestore(snapshot)}
            >
              <RotateCcw size={13} />
            </button>
            <button
              type="button"
              className="tb-btn"
              aria-label="Test restore in sandbox"
              title="Sandbox Test Restore (safe 1:1 copy)"
              disabled={disabled}
              onClick={() => onSandboxRestore(snapshot)}
            >
              <FlaskConical size={13} />
            </button>
            <button
              type="button"
              className="tb-btn"
              aria-label="Edit snapshot note"
              title="Edit note"
              disabled={disabled}
              onClick={() => {
                setDraft(metadata.note ?? "");
                setEditing(true);
              }}
            >
              <Pencil size={13} />
            </button>
            <button
              type="button"
              className="tb-btn"
              aria-label="Delete snapshot"
              title="Delete snapshot"
              disabled={disabled}
              style={{ color: "var(--danger)" }}
              onClick={() => onDelete(snapshot)}
            >
              <Trash2 size={13} />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
