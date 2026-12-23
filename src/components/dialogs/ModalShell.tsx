import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  titleId: string;
  sheet?: boolean;
  children: ReactNode;
}

/**
 * Accessible native <dialog> modal shell rendered in the top layer via portal so overlays
 * never clip inside `.sheet { overflow: hidden }`.
 */
export function ModalShell({
  open,
  onClose,
  titleId,
  sheet = false,
  children,
}: ModalShellProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  const isOutside = (e: React.PointerEvent<HTMLDialogElement>, dialog: HTMLDialogElement) => {
    const r = dialog.getBoundingClientRect();
    return (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    );
  };

  return createPortal(
    <dialog
      ref={ref}
      className={`sbm-dialog ${sheet ? "sbm-dialog--sheet" : ""}`}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (ref.current) {
          ref.current.returnValue = "";
        }
      }}
      onPointerDown={(e) => {
        const dialog = ref.current;
        if (!dialog) return;
        pressedOutsideRef.current = isOutside(e, dialog);
      }}
      onPointerUp={(e) => {
        const dialog = ref.current;
        if (!dialog) return;
        if (pressedOutsideRef.current && isOutside(e, dialog)) {
          onClose();
        }
        pressedOutsideRef.current = false;
      }}
    >
      <div className="sbm-dialog__panel glass-strong">{children}</div>
    </dialog>,
    document.body
  );
}
