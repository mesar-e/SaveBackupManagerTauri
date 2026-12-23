import { AlertTriangle, CopyCheck, RotateCcw, Trash2, X } from "lucide-react";
import type { ConfirmKind } from "../../hooks/useAppState";
import { formatTimestamp } from "../../lib/format";
import { ModalShell } from "./ModalShell";

interface ConfirmDialogProps {
  state: ConfirmKind | null;
  onCancel: () => void;
  onConfirm: (state: ConfirmKind) => void;
}

export function ConfirmDialog({ state, onCancel, onConfirm }: ConfirmDialogProps) {
  const titleId = "confirm-dialog-title";

  let icon = <AlertTriangle size={18} />;
  let title = "Confirm action";
  let description = "";
  let confirmLabel = "Confirm";
  let confirmClass = "btn btn--primary";
  let iconColor = "var(--warning)";

  if (state?.kind === "duplicate") {
    icon = <CopyCheck size={18} />;
    title = "No changes detected";
    description =
      "Nothing has changed since your last backup. Do you still want to create a new backup?";
    confirmLabel = "Create Backup Anyway";
    confirmClass = "btn btn--primary";
    iconColor = "var(--info)";
  } else if (state?.kind === "restore") {
    icon = <RotateCcw size={18} />;
    title = `Restore "${state.game.name}"?`;
    description = `The live save folder will be replaced cleanly with the snapshot from ${formatTimestamp(
      state.snapshot.metadata.createdAtUtc
    )}. An automatic pre-restore safety backup will be created first if live files exist.`;
    confirmLabel = "Restore Save";
    confirmClass = "btn btn--danger-solid";
    iconColor = "var(--warning)";
  } else if (state?.kind === "deleteSnapshot") {
    icon = <Trash2 size={18} />;
    title = "Delete snapshot?";
    const notePart = state.snapshot.metadata.note
      ? ` ("${state.snapshot.metadata.note}")`
      : "";
    description = `The archive from ${formatTimestamp(
      state.snapshot.metadata.createdAtUtc
    )}${notePart} will be permanently deleted from disk.`;
    confirmLabel = "Delete Snapshot";
    confirmClass = "btn btn--danger-solid";
    iconColor = "var(--danger)";
  } else if (state?.kind === "removeGame") {
    icon = <Trash2 size={18} />;
    title = `Remove "${state.game.name}" from library?`;
    description =
      "This removes the entry from your game list only. Your .zip backup archives on disk will remain untouched.";
    confirmLabel = "Remove from Library";
    confirmClass = "btn btn--danger";
    iconColor = "var(--danger)";
  }

  return (
    <ModalShell open={Boolean(state)} onClose={onCancel} titleId={titleId}>
      <div className="dialog__header">
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span style={{ color: iconColor, display: "grid", placeItems: "center" }} aria-hidden="true">
            {icon}
          </span>
          <h1 id={titleId} className="dialog__title">
            {title}
          </h1>
        </div>
        <button
          type="button"
          className="tb-btn"
          aria-label="Close dialog"
          onClick={onCancel}
        >
          <X size={15} />
        </button>
      </div>

      <div className="dialog__body">
        <p style={{ fontSize: "var(--text-md)", color: "var(--text-secondary)", lineHeight: 1.55 }}>
          {description}
        </p>
      </div>

      <div className="dialog__footer">
        <button
          type="button"
          className="btn"
          autoFocus
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type="button"
          className={confirmClass}
          onClick={() => {
            if (state) onConfirm(state);
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}
