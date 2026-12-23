import { describe, expect, it } from "vitest";
import { getAmbientPalette } from "./ambientColors";
import { ACCENT_PRESET_OPTIONS } from "./theme";
import type { AccentPreset } from "../types/ipc";

describe("getAmbientPalette", () => {
  const presets = ACCENT_PRESET_OPTIONS.map((o) => o.id) as AccentPreset[];

  it("derives valid 3-stop Aurora triad for every accent preset in both themes", () => {
    for (const preset of presets) {
      for (const themeMode of ["dark", "light"] as const) {
        const palette = getAmbientPalette({
          accentPreset: preset,
          customAccentHex: "#33aa77",
          themeMode,
        });

        expect(palette.primary).toMatch(/^#[0-9a-f]{6}$/i);
        expect(palette.secondary).toMatch(/^#[0-9a-f]{6}$/i);
        expect(palette.particleTint).toMatch(/^#[0-9a-f]{6}$/i);
        expect(palette.auroraStops).toHaveLength(3);
        for (const stop of palette.auroraStops) {
          expect(stop).toMatch(/^#[0-9a-f]{6}$/i);
        }
        expect(palette.auroraStops[1]).toBe(palette.primary);
        expect(palette.gridLine).toBe(
          themeMode === "dark" ? "#252836" : "#d8dce8"
        );
      }
    }
  });

  it("uses Ember #ff6b35 as primary for ember preset", () => {
    const palette = getAmbientPalette({
      accentPreset: "ember",
      customAccentHex: "#123456",
      themeMode: "dark",
    });
    expect(palette.primary.toLowerCase()).toBe("#ff6b35");
  });

  it("falls back cleanly when customAccentHex is invalid", () => {
    const palette = getAmbientPalette({
      accentPreset: "custom",
      customAccentHex: "not-a-hex",
      themeMode: "dark",
    });
    expect(palette.primary.toLowerCase()).toBe("#ff6b35");
  });
});
