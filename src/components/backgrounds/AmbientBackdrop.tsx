import { useEffect, useMemo, useState } from "react";
import { getAmbientPalette } from "../../lib/ambientColors";
import { isFullscreenAppActive, isTauriRuntime } from "../../lib/ipc";
import type { AppSettings } from "../../types/ipc";
import Aurora from "./Aurora";
import MagicRings from "./MagicRings";
import ParticleRays from "./ParticleRays";
import ShapeGrid from "./ShapeGrid";

interface AmbientBackdropProps {
  settings: AppSettings;
}

const FULLSCREEN_POLL_MS = 3000;

function useShouldPauseAmbient(enabled: boolean): boolean {
  const [visible, setVisible] = useState(() =>
    typeof document !== "undefined"
      ? document.visibilityState === "visible"
      : true
  );
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  const [fullscreenActive, setFullscreenActive] = useState(false);

  useEffect(() => {
    const onVis = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);

    let mq: MediaQueryList | null = null;
    const onMotion = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    if (window.matchMedia) {
      mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      mq.addEventListener("change", onMotion);
    }

    return () => {
      document.removeEventListener("visibilitychange", onVis);
      mq?.removeEventListener("change", onMotion);
    };
  }, []);

  useEffect(() => {
    if (!enabled || !visible || !isTauriRuntime()) {
      setFullscreenActive(false);
      return;
    }

    let cancelled = false;
    const check = () => {
      void isFullscreenAppActive().then((active) => {
        if (!cancelled) {
          setFullscreenActive(active);
        }
      });
    };

    check();
    const id = window.setInterval(check, FULLSCREEN_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [enabled, visible]);

  return !visible || reducedMotion || fullscreenActive;
}

export function AmbientBackdrop({ settings }: AmbientBackdropProps) {
  const mode = settings.ambientBackground ?? "aurora";
  const isPaused = useShouldPauseAmbient(mode !== "off");
  const themeMode = settings.themeMode;

  const palette = useMemo(
    () => getAmbientPalette(settings),
    [settings.accentPreset, settings.customAccentHex, settings.themeMode]
  );

  if (mode === "off") {
    return null;
  }

  return (
    <div className="ambient-backdrop" aria-hidden="true">
      {mode === "aurora" ? (
        <Aurora
          colorStops={palette.auroraStops}
          amplitude={1}
          blend={0.5}
          height={0.45}
          speed={1}
          glow={0.6}
          opacity={themeMode === "dark" ? 0.58 : 0.42}
          lightMode={themeMode === "light"}
          paused={isPaused}
        />
      ) : null}

      {mode === "shape-grid" ? (
        <ShapeGrid
          shape="diamond"
          direction="right"
          lineColor={palette.gridLine}
          hoverColor={palette.primary}
          hoverFillColor={palette.primary}
          fillOpacity={0.15}
          cellSize={40}
          speed={0.4}
          tiltX={0}
          tiltY={0}
          rainbow={false}
          glow={0.5}
          clickCascade={false}
          opacity={themeMode === "dark" ? 0.72 : 0.58}
          paused={isPaused}
        />
      ) : null}

      {mode === "particle-rays" ? (
        <ParticleRays
          color={palette.primary}
          particleColor={palette.particleTint}
          angle={0}
          spread={2.2}
          particleCount={15000}
          sparkle={1}
          rippleStrength={0.2}
          intro={true}
          intensity={0.55}
          length={0.7}
          rayCount={30}
          particleSize={0.9}
          speed={0.3}
          lightMode={themeMode === "light"}
          paused={isPaused}
          style={{ opacity: themeMode === "dark" ? 0.68 : 0.48 }}
        />
      ) : null}

      {mode === "magic-rings" ? (
        <MagicRings
          color={palette.primary}
          colorTwo={palette.secondary}
          motion="pulse"
          ringCount={6}
          speed={1}
          lineThickness={2}
          glow={1}
          hoverScale={1}
          hoverIntensity={0}
          clickBurst={false}
          opacity={themeMode === "dark" ? 0.62 : 0.45}
          theme={themeMode}
          paused={isPaused}
        />
      ) : null}
    </div>
  );
}
