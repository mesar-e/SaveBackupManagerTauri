export type DetectedOs = "windows" | "mac" | "linux";

export function detectOs(): DetectedOs {
  if (typeof navigator === "undefined") return "linux";
  const ua = navigator.userAgent.toLowerCase();
  const platform =
    (
      (navigator as unknown as { userAgentData?: { platform?: string } })
        .userAgentData?.platform ?? navigator.platform
    )?.toLowerCase() ?? "";

  if (platform.includes("win") || ua.includes("windows")) return "windows";
  if (platform.includes("mac") || ua.includes("macintosh") || ua.includes("mac os"))
    return "mac";
  return "linux";
}

export function applyOsAttribute(
  root: HTMLElement = document.documentElement
): DetectedOs {
  const os = detectOs();
  root.setAttribute("data-os", os);
  return os;
}
