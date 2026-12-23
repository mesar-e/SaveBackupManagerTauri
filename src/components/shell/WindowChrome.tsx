import type { ReactNode } from "react";
import type { DetectedOs } from "../../lib/os";
import type { UiLayoutMode } from "../../types/ipc";

interface WindowChromeProps {
  os: DetectedOs;
  layoutMode: UiLayoutMode;
  sidebarCollapsed: boolean;
  backdrop?: ReactNode;
  children: ReactNode;
}

export function WindowChrome({
  os,
  layoutMode,
  sidebarCollapsed,
  backdrop,
  children,
}: WindowChromeProps) {
  const modeClass =
    layoutMode === "CardGrid"
      ? "win--grid"
      : sidebarCollapsed
        ? "win--rail"
        : "";

  return (
    <div className={`win sbm-shell ${modeClass}`} data-os={os}>
      {backdrop}
      <div className="sbm-frame">{children}</div>
    </div>
  );
}
