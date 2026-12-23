import { beforeEach, describe, expect, it } from "vitest";
import { accentVars, contrast, hexToRgb } from "../design/accent-engine";
import { applyTheme, EMBER_HEX } from "./theme";

describe("Prism UI theme engine", () => {
  beforeEach(() => {
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.removeAttribute("data-density");
    document.documentElement.removeAttribute("data-accent");
    document.documentElement.classList.remove("no-blur");
  });

  it("applies Obsidian dark, comfortable density, and EmberDark (#FF6B35) by default", () => {
    applyTheme({
      themeMode: "dark",
      density: "comfortable",
      accentPreset: "ember",
      customAccentHex: EMBER_HEX,
      noBlur: false,
    });

    const root = document.documentElement;
    expect(root.getAttribute("data-theme")).toBe("dark");
    expect(root.getAttribute("data-density")).toBe("comfortable");
    expect(root.classList.contains("no-blur")).toBe(false);
    expect(root.style.getPropertyValue("--accent-solid")).not.toBe("");
  });

  it("switches to Porcelain light, compact density, built-in presets, and no-blur", () => {
    applyTheme({
      themeMode: "light",
      density: "compact",
      accentPreset: "cyan",
      customAccentHex: EMBER_HEX,
      noBlur: true,
    });

    const root = document.documentElement;
    expect(root.getAttribute("data-theme")).toBe("light");
    expect(root.getAttribute("data-density")).toBe("compact");
    expect(root.getAttribute("data-accent")).toBe("cyan");
    expect(root.classList.contains("no-blur")).toBe(true);
    expect(root.style.getPropertyValue("--accent-solid")).toBe("");
  });

  it("guarantees >= 4.5:1 WCAG-AA text contrast for custom accents on dark and light surfaces", () => {
    const darkVars = accentVars("#3344FF", "dark");
    applyTheme({
      themeMode: "dark",
      density: "comfortable",
      accentPreset: "custom",
      customAccentHex: "#3344FF",
      noBlur: false,
    });
    const appliedDark = document.documentElement.style.getPropertyValue("--accent");
    expect(contrast(hexToRgb(appliedDark), hexToRgb("#14151c"))).toBeGreaterThanOrEqual(4.5);
    expect(appliedDark).toBe(darkVars["--accent"]);

    applyTheme({
      themeMode: "light",
      density: "comfortable",
      accentPreset: "custom",
      customAccentHex: "#FFE600",
      noBlur: false,
    });
    const appliedLight = document.documentElement.style.getPropertyValue("--accent");
    expect(contrast(hexToRgb(appliedLight), hexToRgb("#ffffff"))).toBeGreaterThanOrEqual(4.5);
  });
});
