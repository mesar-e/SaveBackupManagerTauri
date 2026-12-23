import { useEffect, useState } from "react";
import { getGames, getSettings, isTauriRuntime } from "./lib/ipc";
import type { AppSettings, GameEntry } from "./types/ipc";

export function App() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [games, setGames] = useState<GameEntry[]>([]);

  useEffect(() => {
    if (!isTauriRuntime()) {
      document.documentElement.dataset.preview = "true";
    }
    void Promise.all([getSettings(), getGames()]).then(([s, g]) => {
      setSettings(s);
      setGames(g);
    });
  }, []);

  return (
    <div className="win canvas">
      <aside className="sidebar glass" aria-label="Game library">
        <div style={{ padding: "14px 12px" }}>
          <div style={{ fontWeight: 700, fontSize: "14px" }}>SaveBackupManager</div>
          <div className="tnum" style={{ fontSize: "11px", color: "var(--text-tertiary)", marginTop: "4px" }}>
            {games.length} games loaded
          </div>
        </div>
      </aside>
      <main className="sheet solid" style={{ padding: "24px" }}>
        <h1 style={{ fontSize: "19px", fontWeight: 700 }}>SaveBackupManager</h1>
        <p style={{ color: "var(--text-secondary)", marginTop: "6px" }}>
          M0 scaffold ready — theme: {settings?.themeMode ?? "dark"}, accent:{" "}
          {settings?.accentPreset ?? "ember"}.
        </p>
      </main>
    </div>
  );
}
