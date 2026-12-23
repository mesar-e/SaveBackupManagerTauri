import type { ReactNode } from "react";
import type { DetectedOs } from "../../lib/os";
import type { UiLayoutMode } from "../../types/ipc";

interface WindowChromeProps {
  os: DetectedOs;
  layoutMode: UiLayoutMode;
  sidebarCollapsed: boolean;
  children: ReactNode;
}

export function WindowChrome({
  os,
  layoutMode,
  sidebarCollapsed,
  children,
}: WindowChromeProps) {
  const modeClass =
    layoutMode === "CardGrid"
      ? "win--grid"
      : sidebarCollapsed
        ? "win--rail"
        : "";

  return (
    <div className={`win canvas ${modeClass}`} data-os={os}>
      {children}
    </div>
  );
}
