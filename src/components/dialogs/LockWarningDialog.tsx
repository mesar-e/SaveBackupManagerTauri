import { AlertTriangle, RefreshCw, X } from "lucide-react";
import type { LockWarningState } from "../../hooks/useAppState";
import { ModalShell } from "./ModalShell";

interface LockWarningDialogProps {
  state: LockWarningState | null;
  onClose: () => void;
}

export function LockWarningDialog({ state, onClose }: LockWarningDialogProps) {
  const titleId = "lock-warning-title";
  const report = state?.report;

  return (
    <ModalShell open={Boolean(state)} onClose={onClose} titleId={titleId}>
      <div className="dialog__header">
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span
            style={{ color: "var(--warning)", display: "grid", placeItems: "center" }}
            aria-hidden="true"
          >
            <AlertTriangle size={18} />
          </span>
          <h1 id={titleId} className="dialog__title">
            Game is running or save files are locked
          </h1>
        </div>
        <button
          type="button"
          className="tb-btn"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={15} />
        </button>
      </div>

      <div className="dialog__body" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <p style={{ fontSize: "var(--text-base)", color: "var(--text-secondary)", lineHeight: 1.5 }}>
          Close the game (and any launcher holding save files open) before retrying so your backup or restore stays consistent.
        </p>

        {report && report.runningProcesses.length > 0 ? (
          <div className="field">
            <span className="field__label">Running Processes</span>
            <div className="lock-list" role="list">
              {report.runningProcesses.map((proc) => (
                <div key={proc} className="lock-list__item" role="listitem" title={proc}>
                  {proc}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {report && report.lockedFiles.length > 0 ? (
          <div className="field">
            <span className="field__label">Locked Files</span>
            <div className="lock-list" role="list">
              {report.lockedFiles.map((file) => (
                <div key={file} className="lock-list__item" role="listitem" title={file}>
                  {file}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div className="dialog__footer">
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
        <button
          type="button"
          className="btn btn--primary"
          autoFocus
          onClick={() => {
            const retry = state?.retry;
            onClose();
            retry?.();
          }}
        >
          <RefreshCw size={13} />
          Retry
        </button>
      </div>
    </ModalShell>
  );
}
