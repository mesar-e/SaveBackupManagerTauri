/**
 * Prism UI — Custom Accent Engine (WCAG-AA Contrast Generator)
 * Based on Prism Design System (Obsidian Glass) by Jan Sechovec and
 * Prism contributors — MIT License.
 *
 * Converts any single brand hex colour into the exact set of CSS accent tokens
 * defined in tokens.css (§4), adjusted per theme so accent text meets >= 4.5:1
 * contrast against --surface-raised and solid fills meet >= 2:1 against
 * --surface-base.
 */

export type Rgb = [number, number, number];

/** Normalizes `#abc`, `abc`, `#aabbcc`, or `aabbcc` to `#aabbcc`; otherwise `null`. */
export function parseHex(text: string | undefined | null): string | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((text ?? "").trim());
  if (!m) return null;
  const h = m[1]!.toLowerCase();
  return `#${h.length === 3 ? [...h].map((c) => c + c).join("") : h}`;
}

export function hexToRgb(hex: string): Rgb {
  const h = parseHex(hex) ?? "#000000";
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
}

export function rgbToHex([r, g, b]: Rgb): string {
  const part = (v: number) =>
    Math.round(Math.min(255, Math.max(0, v)))
      .toString(16)
      .padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

/** Hue 0–360, saturation and value 0–1. */
export function hsvToRgb(h: number, s: number, v: number): Rgb {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5) * 255, f(3) * 255, f(1) * 255];
}

export function rgbToHsv([r, g, b]: Rgb): [number, number, number] {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const d = max - Math.min(rn, gn, bn);
  let h = 0;
  if (d) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
  }
  return [(h * 60 + 360) % 360, max ? d / max : 0, max];
}

function rgbToHsl([r, g, b]: Rgb): [number, number, number] {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  const [h] = rgbToHsv([r, g, b]);
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

/** WCAG 2.x relative luminance. */
function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1–21. */
export function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** Steps lightness (keeping hue) until `rgb` reaches `min` contrast against `against`. */
function readableOn(rgb: Rgb, against: Rgb, min: number, lighter: boolean): Rgb {
  if (contrast(rgb, against) >= min) return rgb;
  const [h, s, l0] = rgbToHsl(rgb);
  for (let l = l0; lighter ? l <= 1 : l >= 0; l += lighter ? 0.01 : -0.01) {
    const c = hslToRgb(h, s, Math.min(1, Math.max(0, l)));
    if (contrast(c, against) >= min) return c;
  }
  return lighter ? [255, 255, 255] : [0, 0, 0];
}

function shiftLightness(rgb: Rgb, by: number): Rgb {
  const [h, s, l] = rgbToHsl(rgb);
  return hslToRgb(h, s, Math.min(1, Math.max(0, l + by)));
}

function shiftHue(rgb: Rgb, by: number): Rgb {
  const [h, s, l] = rgbToHsl(rgb);
  return hslToRgb((h + by + 360) % 360, s, l);
}

/** Theme reference surfaces matching tokens.css (--surface-base / --surface-raised). */
const SURFACE = { dark: hexToRgb("#0d0e13"), light: hexToRgb("#fbfbfd") };
const RAISED = { dark: hexToRgb("#14151c"), light: hexToRgb("#ffffff") };
const INK = hexToRgb("#111318");
const WHITE: Rgb = [255, 255, 255];

/** Returns `#ffffff` or `#111318`, whichever yields higher contrast on `hex`. */
export function inkOn(hex: string): string {
  const c = hexToRgb(hex);
  return contrast(c, WHITE) >= contrast(c, INK) ? "#ffffff" : "#111318";
}

/** Computes accent CSS custom properties for a picked hex colour and theme. */
export function accentVars(hex: string, theme: "dark" | "light"): Record<string, string> {
  const base = hexToRgb(hex);
  const dark = theme === "dark";
  const text = readableOn(base, RAISED[theme], 4.5, dark);
  const solid = readableOn(base, SURFACE[theme], 2, dark);
  const hover = shiftLightness(solid, dark ? 0.06 : -0.06);
  const tint = dark ? (solid.map((v, i) => (v + text[i]!) / 2) as Rgb) : solid;
  const solidHex = rgbToHex(solid);
  return {
    "--accent": rgbToHex(text),
    "--accent-rgb": tint.map((v) => Math.round(v)).join(" "),
    "--accent-solid": solidHex,
    "--accent-solid-hover": rgbToHex(hover),
    "--accent-contrast": inkOn(solidHex),
    "--accent-2": rgbToHex(shiftHue(solid, -35)),
  };
}

const ACCENT_VARS = [
  "--accent",
  "--accent-rgb",
  "--accent-solid",
  "--accent-solid-hover",
  "--accent-contrast",
  "--accent-2",
];

/** Applies a custom accent hex to an element (typically `document.documentElement`), or resets with `null`. */
export function setCustomAccent(el: HTMLElement, hex: string | null, theme: "dark" | "light") {
  if (!hex) {
    for (const v of ACCENT_VARS) el.style.removeProperty(v);
    return;
  }
  for (const [k, v] of Object.entries(accentVars(hex, theme))) {
    el.style.setProperty(k, v);
  }
}
