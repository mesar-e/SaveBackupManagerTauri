import { useMemo, useState } from "react";
import {
  Database,
  FolderOpen,
  HardDrive,
  Palette,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { parseHex } from "../../design/accent-engine";
import { pickFolder } from "../../lib/dialogs";
import { formatTimestamp } from "../../lib/format";
import { ACCENT_PRESET_OPTIONS } from "../../lib/theme";
import type {
  AmbientBackground,
  AppSettings,
  CompressionLevel,
  DensityMode,
  ThemeMode,
  UiLayoutMode,
} from "../../types/ipc";
import { ModalShell } from "./ModalShell";

type SettingsSection = "storage" | "backup" | "manifest" | "appearance";

interface SettingsDialogProps {
  open: boolean;
  settings: AppSettings;
  isUpdatingManifest: boolean;
  isDiscovering: boolean;
  onClose: () => void;
  onUpdate: (patch: Partial<AppSettings>) => Promise<void>;
  onOpenFolder: (path: string) => void;
  onUpdateManifest: () => Promise<void>;
  onRescanLibrary: () => Promise<void>;
}

const SECTIONS: { id: SettingsSection; label: string; icon: typeof HardDrive; keywords: string }[] = [
  { id: "storage", label: "Storage", icon: HardDrive, keywords: "backup root folder path open browse" },
  { id: "backup", label: "Backup & Safety", icon: ShieldCheck, keywords: "compression zip process lock check" },
  { id: "manifest", label: "Manifest & Discovery", icon: Database, keywords: "ludusavi url update rescan library" },
  { id: "appearance", label: "Appearance", icon: Palette, keywords: "theme dark light obsidian porcelain density compact accent color blur transparency layout grid ambient background aurora rings rays" },
];

export function SettingsDialog({
  open,
  settings,
  isUpdatingManifest,
  isDiscovering,
  onClose,
  onUpdate,
  onOpenFolder,
  onUpdateManifest,
  onRescanLibrary,
}: SettingsDialogProps) {
  const titleId = "settings-dialog-title";
  const [active, setActive] = useState<SettingsSection>("appearance");
  const [navSearch, setNavSearch] = useState("");
  const [hexDraft, setHexDraft] = useState(settings.customAccentHex);

  const visibleSections = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return SECTIONS;
    return SECTIONS.filter(
      (s) => s.label.toLowerCase().includes(q) || s.keywords.includes(q)
    );
  }, [navSearch]);

  const currentSection =
    visibleSections.find((s) => s.id === active)?.id ??
    visibleSections[0]?.id ??
    active;

  const handleBrowseBackupRoot = async () => {
    const picked = await pickFolder("Choose backup root folder");
    if (picked) {
      await onUpdate({ backupRootPath: picked });
    }
  };

  const applyCustomHex = (raw: string) => {
    setHexDraft(raw);
    const valid = parseHex(raw);
    if (valid) {
      void onUpdate({ accentPreset: "custom", customAccentHex: valid });
    }
  };

  return (
    <ModalShell open={open} onClose={onClose} titleId={titleId} sheet>
      <div className="settings-shell">
        <nav className="snav" aria-label="Settings categories">
          <div className="search-wrap">
            <span className="search-wrap__icon" aria-hidden="true">
              <Search size={13} />
            </span>
            <input
              type="search"
              className="input"
              aria-label="Search settings"
              placeholder="Search settings…"
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
            />
          </div>

          <div className="snav__list">
            {visibleSections.map((sec) => {
              const Icon = sec.icon;
              return (
                <button
                  key={sec.id}
                  type="button"
                  className={`side-item ${currentSection === sec.id ? "on" : ""}`}
                  style={{ width: "100%", border: 0, textAlign: "start" }}
                  onClick={() => setActive(sec.id)}
                >
                  <Icon size={15} />
                  <span className="side-item__label">{sec.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="scontent">
          <div className="scontent__head">
            <h1 id={titleId} className="dialog__title">
              {SECTIONS.find((s) => s.id === currentSection)?.label ?? "Settings"}
            </h1>
            <button
              type="button"
              className="tb-btn"
              aria-label="Close settings"
              onClick={onClose}
            >
              <X size={15} />
            </button>
          </div>

          <div className="sbody">
            {currentSection === "storage" ? (
              <div>
                <h2 className="sgroup__title">Backup Location</h2>
                <div className="card">
                  <div className="srow srow--start" style={{ flexDirection: "column", alignItems: "stretch", gap: "10px" }}>
                    <div className="srow__txt">
                      <div className="srow__t1">Backup Root Folder</div>
                      <div className="srow__t2 font-mono" style={{ wordBreak: "break-all" }}>
                        {settings.backupRootPath}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={() => void handleBrowseBackupRoot()}
                      >
                        Browse…
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm btn--ghost"
                        onClick={() => onOpenFolder(settings.backupRootPath)}
                      >
                        <FolderOpen size={13} />
                        Open Backups Folder
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {currentSection === "backup" ? (
              <div>
                <h2 className="sgroup__title">Compression & Safety</h2>
                <div className="card">
                  <div className="srow">
                    <div className="srow__txt">
                      <div className="srow__t1">ZIP Compression</div>
                      <div className="srow__t2">
                        Fastest balances quick backups and small archives.
                      </div>
                    </div>
                    <select
                      className="select"
                      aria-label="ZIP compression level"
                      value={settings.compressionLevel}
                      onChange={(e) =>
                        void onUpdate({
                          compressionLevel: e.target.value as CompressionLevel,
                        })
                      }
                    >
                      <option value="Fastest">Fastest</option>
                      <option value="Optimal">Optimal</option>
                      <option value="NoCompression">No Compression</option>
                    </select>
                  </div>

                  <div className="srow">
                    <div className="srow__txt">
                      <div className="srow__t1">Check Running Processes</div>
                      <div className="srow__t2">
                        Block backups and restores while the game executable is open.
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-label="Check running processes"
                      aria-checked={settings.checkRunningProcesses}
                      className={`switch ${settings.checkRunningProcesses ? "on" : ""}`}
                      onClick={() =>
                        void onUpdate({
                          checkRunningProcesses: !settings.checkRunningProcesses,
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            ) : null}

            {currentSection === "manifest" ? (
              <div>
                <h2 className="sgroup__title">Ludusavi Manifest</h2>
                <div className="card">
                  <div className="srow srow--start" style={{ flexDirection: "column", alignItems: "stretch", gap: "8px" }}>
                    <div className="srow__txt">
                      <div className="srow__t1">Manifest Source URL</div>
                      <div className="srow__t2">
                        Fetches YAML or JSON definitions and stores them atomically for offline use.
                      </div>
                    </div>
                    <input
                      type="url"
                      className="input font-mono"
                      aria-label="Manifest URL"
                      value={settings.manifestUrl}
                      onChange={(e) =>
                        void onUpdate({ manifestUrl: e.target.value })
                      }
                    />
                  </div>

                  <div className="srow">
                    <div className="srow__txt">
                      <div className="srow__t1">Last Updated</div>
                      <div className="srow__t2 tnum font-mono">
                        {settings.lastManifestUpdatedUtc
                          ? formatTimestamp(settings.lastManifestUpdatedUtc)
                          : "Bundled offline snapshot"}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        type="button"
                        className="btn btn--sm"
                        disabled={isUpdatingManifest}
                        onClick={() => void onUpdateManifest()}
                      >
                        <RefreshCw
                          size={12}
                          className={isUpdatingManifest ? "animate-spin" : undefined}
                        />
                        Update Manifest
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm btn--ghost"
                        disabled={isDiscovering}
                        onClick={() => void onRescanLibrary()}
                      >
                        Rescan Library
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {currentSection === "appearance" ? (
              <>
                <div>
                  <h2 className="sgroup__title">Theme & Layout</h2>
                  <div className="card">
                    <div className="srow">
                      <div className="srow__txt">
                        <div className="srow__t1">Surface Theme</div>
                        <div className="srow__t2">
                          Choose Obsidian Dark or Porcelain Light.
                        </div>
                      </div>
                      <div className="segmented segmented--sm" role="group" aria-label="Surface theme">
                        {(["dark", "light"] as ThemeMode[]).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            className={`segmented__item ${settings.themeMode === mode ? "on" : ""}`}
                            aria-pressed={settings.themeMode === mode}
                            onClick={() => void onUpdate({ themeMode: mode })}
                          >
                            {mode === "dark" ? "Obsidian Dark" : "Porcelain Light"}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="srow">
                      <div className="srow__txt">
                        <div className="srow__t1">Library Layout</div>
                        <div className="srow__t2">
                          Docked library rail or full-width card grid.
                        </div>
                      </div>
                      <div className="segmented segmented--sm" role="group" aria-label="Library layout">
                        {(["MasterDetail", "CardGrid"] as UiLayoutMode[]).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            className={`segmented__item ${settings.layoutMode === mode ? "on" : ""}`}
                            aria-pressed={settings.layoutMode === mode}
                            onClick={() => void onUpdate({ layoutMode: mode })}
                          >
                            {mode === "MasterDetail" ? "MasterDetail" : "CardGrid"}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="srow">
                      <div className="srow__txt">
                        <div className="srow__t1">Row Density</div>
                        <div className="srow__t2">
                          Comfortable (44 px) or Compact (30 px) snapshot rows.
                        </div>
                      </div>
                      <div className="segmented segmented--sm" role="group" aria-label="Row density">
                        {(["comfortable", "compact"] as DensityMode[]).map((d) => (
                          <button
                            key={d}
                            type="button"
                            className={`segmented__item ${settings.density === d ? "on" : ""}`}
                            aria-pressed={settings.density === d}
                            onClick={() => void onUpdate({ density: d })}
                          >
                            {d === "comfortable" ? "Comfortable" : "Compact"}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="srow">
                      <div className="srow__txt">
                        <div className="srow__t1">Reduce Transparency</div>
                        <div className="srow__t2">
                          Replaces glass blur with crisp solid surfaces (no-blur mode).
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-label="Reduce transparency"
                        aria-checked={settings.noBlur}
                        className={`switch ${settings.noBlur ? "on" : ""}`}
                        onClick={() => void onUpdate({ noBlur: !settings.noBlur })}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <h2 className="sgroup__title">Ambient Background</h2>
                  <div className="card">
                    <div className="srow srow--start" style={{ flexDirection: "column", alignItems: "stretch", gap: "10px" }}>
                      <div className="segmented segmented--sm" role="group" aria-label="Ambient background" style={{ flexWrap: "wrap", alignSelf: "flex-start" }}>
                        {(
                          [
                            { id: "aurora", label: "Aurora" },
                            { id: "shape-grid", label: "Shape Grid" },
                            { id: "particle-rays", label: "Particle Rays" },
                            { id: "magic-rings", label: "Magic Rings" },
                            { id: "off", label: "Off" },
                          ] as { id: AmbientBackground; label: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className={`segmented__item ${(settings.ambientBackground ?? "aurora") === opt.id ? "on" : ""}`}
                            aria-pressed={(settings.ambientBackground ?? "aurora") === opt.id}
                            onClick={() => void onUpdate({ ambientBackground: opt.id })}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <span className="field__hint">
                        Automatically pauses when minimized or while a fullscreen game is active.
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <h2 className="sgroup__title">Accent Color</h2>
                  <div className="card">
                    <div className="srow srow--start" style={{ flexDirection: "column", alignItems: "stretch", gap: "12px" }}>
                      <div className="swatch-grid" role="group" aria-label="Accent presets">
                        {ACCENT_PRESET_OPTIONS.map((preset) => {
                          const isActive = settings.accentPreset === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              className={`swatch-btn ${isActive ? "is-active" : ""}`}
                              aria-label={`${preset.label} accent`}
                              aria-pressed={isActive}
                              title={preset.label}
                              onClick={() => {
                                if (preset.id === "custom") {
                                  const valid =
                                    parseHex(hexDraft) ?? settings.customAccentHex;
                                  void onUpdate({
                                    accentPreset: "custom",
                                    customAccentHex: valid,
                                  });
                                } else {
                                  void onUpdate({ accentPreset: preset.id });
                                }
                              }}
                            >
                              <span
                                className={`swatch-btn__dot ${preset.id === "custom" ? "swatch-btn__dot--custom" : ""}`}
                                style={
                                  preset.id === "custom"
                                    ? undefined
                                    : { background: preset.hex }
                                }
                              />
                            </button>
                          );
                        })}
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                        <input
                          type="color"
                          aria-label="Custom accent color picker"
                          value={parseHex(settings.customAccentHex) ?? settings.customAccentHex}
                          onChange={(e) => applyCustomHex(e.target.value)}
                          style={{ width: "32px", height: "28px", border: 0, background: "transparent", cursor: "pointer" }}
                        />
                        <input
                          type="text"
                          className="input font-mono"
                          aria-label="Custom accent hex"
                          value={hexDraft}
                          onChange={(e) => applyCustomHex(e.target.value)}
                          style={{ width: "110px" }}
                        />
                        <span className="field__hint">
                          Automatically tuned for WCAG-AA (4.5:1) contrast on both themes.
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
