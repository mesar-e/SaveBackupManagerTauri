import {
  hexToRgb,
  hsvToRgb,
  parseHex,
  rgbToHex,
  rgbToHsv,
} from "../design/accent-engine";
import { DEFAULT_ACCENT_HEX, type AppSettings } from "../types/ipc";
import { ACCENT_PRESET_OPTIONS, EMBER_HEX } from "./theme";

export interface AmbientPalette {
  primary: string;
  secondary: string;
  auroraStops: [string, string, string];
  particleTint: string;
  gridLine: string;
}

function shiftHsv(
  hex: string,
  hueDelta: number,
  satScale = 1,
  valDelta = 0
): string {
  const [h, s, v] = rgbToHsv(hexToRgb(hex));
  const nextH = (h + hueDelta + 360) % 360;
  const nextS = Math.max(0, Math.min(1, s * satScale));
  const nextV = Math.max(0, Math.min(1, v + valDelta));
  return rgbToHex(hsvToRgb(nextH, nextS, nextV));
}

export function resolveActiveAccentHex(
  settings: Pick<AppSettings, "accentPreset" | "customAccentHex">
): string {
  if (settings.accentPreset === "ember") {
    return EMBER_HEX;
  }
  if (settings.accentPreset === "custom") {
    return parseHex(settings.customAccentHex) ?? DEFAULT_ACCENT_HEX;
  }
  const match = ACCENT_PRESET_OPTIONS.find(
    (opt) => opt.id === settings.accentPreset
  );
  return match?.hex ?? EMBER_HEX;
}

/**
 * Derives accent-synced color stops for all React Bits ambient backgrounds.
 * Keeps dark/light polarity balanced without overriding tuned surface tokens.
 */
export function getAmbientPalette(
  settings: Pick<AppSettings, "accentPreset" | "customAccentHex" | "themeMode">
): AmbientPalette {
  const primary = resolveActiveAccentHex(settings);
  const isDark = settings.themeMode === "dark";

  const warm = shiftHsv(primary, -28, 1.0, isDark ? 0.06 : -0.04);
  const cool = shiftHsv(primary, 32, 1.0, isDark ? 0.02 : -0.04);
  const secondary = shiftHsv(primary, 35, 1.0, 0);
  const particleTint = shiftHsv(
    primary,
    -18,
    isDark ? 0.85 : 1.05,
    isDark ? 0.14 : -0.14
  );

  return {
    primary,
    secondary,
    auroraStops: [warm, primary, cool],
    particleTint,
    gridLine: isDark ? "#252836" : "#d8dce8",
  };
}
