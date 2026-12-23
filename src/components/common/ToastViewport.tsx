import { createPortal } from "react-dom";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export type ToastTone = "success" | "error" | "info" | "warning";

export interface ToastItem {
  id: string;
  tone: ToastTone;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastViewportProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastViewport({ toasts, onDismiss }: ToastViewportProps) {
  if (toasts.length === 0) return null;

  return createPortal(
    <div className="toast-stack" role="region" aria-label="Notifications" aria-live="polite">
      {toasts.map((toast) => {
        const variantClass =
          toast.tone === "success"
            ? "toast--success"
            : toast.tone === "error"
              ? "toast--error"
              : "";
        return (
          <div key={toast.id} className={`toast glass-strong ${variantClass}`} role="status">
            <span className="toast__icon" aria-hidden="true">
              {toast.tone === "success" ? (
                <CheckCircle2 size={16} />
              ) : toast.tone === "error" ? (
                <AlertCircle size={16} />
              ) : (
                <Info size={16} />
              )}
            </span>
            <div className="toast__body">
              <div className="toast__title">{toast.title}</div>
              {toast.message ? <div className="toast__text">{toast.message}</div> : null}
              {toast.actionLabel && toast.onAction ? (
                <div style={{ marginTop: "6px" }}>
                  <button
                    type="button"
                    className="btn btn--sm btn--ghost"
                    onClick={() => {
                      toast.onAction?.();
                      onDismiss(toast.id);
                    }}
                  >
                    {toast.actionLabel}
                  </button>
                </div>
              ) : null}
            </div>
            <button
              type="button"
              className="tb-btn"
              aria-label="Dismiss notification"
              onClick={() => onDismiss(toast.id)}
              style={{ width: "24px", height: "24px", flex: "none" }}
            >
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>,
    document.body
  );
}
