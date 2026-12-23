import {
  contrast,
  hexToRgb,
  parseHex,
  rgbToHex,
  setCustomAccent,
} from "../design/accent-engine";
import {
  DEFAULT_ACCENT_HEX,
  type AccentPreset,
  type AppSettings,
} from "../types/ipc";

export const EMBER_HEX = "#FF6B35";

export interface AccentPresetOption {
  id: AccentPreset;
  label: string;
  swatchVar?: string;
  hex?: string;
}

export const ACCENT_PRESET_OPTIONS: AccentPresetOption[] = [
  { id: "ember", label: "Ember", hex: EMBER_HEX },
  { id: "prism", label: "Prism", hex: "#7C6CF7" },
  { id: "cyan", label: "Cyan", hex: "#22B8CF" },
  { id: "emerald", label: "Emerald", hex: "#22B573" },
  { id: "amber", label: "Amber", hex: "#E6A23C" },
  { id: "rose", label: "Rose", hex: "#F06595" },
  { id: "graphite", label: "Graphite", hex: "#8B93A7" },
  { id: "custom", label: "Custom" },
];

/** Ensures rounded hex `--accent` maintains strict WCAG-AA >= 4.5:1 contrast against `--surface-raised`. */
function nudgeAccentTextToAA(
  root: HTMLElement,
  theme: "dark" | "light"
): void {
  const current = root.style.getPropertyValue("--accent").trim();
  if (!current) return;
  const bg = hexToRgb(theme === "dark" ? "#14151c" : "#ffffff");
  let rgb = hexToRgb(current);
  let guard = 0;
  while (contrast(rgb, bg) < 4.5 && guard < 40) {
    rgb =
      theme === "dark"
        ? [
            Math.min(255, rgb[0] + 2),
            Math.min(255, rgb[1] + 2),
            Math.min(255, rgb[2] + 2),
          ]
        : [
            Math.max(0, rgb[0] - 2),
            Math.max(0, rgb[1] - 2),
            Math.max(0, rgb[2] - 2),
          ];
    guard += 1;
  }
  root.style.setProperty("--accent", rgbToHex(rgb));
}

export function applyTheme(
  settings: Pick<
    AppSettings,
    "themeMode" | "density" | "accentPreset" | "customAccentHex" | "noBlur"
  >,
  root: HTMLElement = document.documentElement
): void {
  root.setAttribute("data-theme", settings.themeMode);
  root.setAttribute("data-density", settings.density);
  root.classList.toggle("no-blur", settings.noBlur);

  if (settings.accentPreset === "ember") {
    root.setAttribute("data-accent", "prism");
    setCustomAccent(root, EMBER_HEX, settings.themeMode);
    nudgeAccentTextToAA(root, settings.themeMode);
  } else if (settings.accentPreset === "custom") {
    const valid = parseHex(settings.customAccentHex) ?? DEFAULT_ACCENT_HEX;
    root.setAttribute("data-accent", "prism");
    setCustomAccent(root, valid, settings.themeMode);
    nudgeAccentTextToAA(root, settings.themeMode);
  } else {
    setCustomAccent(root, null, settings.themeMode);
    root.setAttribute("data-accent", settings.accentPreset);
  }
}
