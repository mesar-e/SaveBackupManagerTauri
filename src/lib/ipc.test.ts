import { beforeEach, describe, expect, it } from "vitest";
import {
  createBackup,
  createProfile,
  deleteSnapshot,
  getGames,
  getSettings,
  isTauriRuntime,
  listSnapshots,
  precheckBackup,
  removeGame,
  restoreSnapshot,
  restoreToSandbox,
  saveSettings,
  setActiveProfile,
  updateManifest,
  updateSnapshotNote,
  upsertGame,
} from "./ipc";
import { resetMockState } from "./mockIpc";
import type { ProgressEvent } from "../types/ipc";

describe("ipc mock browser preview fallback", () => {
  beforeEach(() => {
    resetMockState();
  });

  it("detects plain browser environment when __TAURI_INTERNALS__ is absent", () => {
    expect(isTauriRuntime()).toBe(false);
  });

  it("loads and persists settings with EmberDark default accent", async () => {
    const initial = await getSettings();
    expect(initial.schemaVersion).toBe(1);
    expect(initial.themeMode).toBe("dark");
    expect(initial.accentPreset).toBe("ember");
    expect(initial.customAccentHex).toBe("#FF6B35");
    expect(initial.layoutMode).toBe("MasterDetail");

    const updated = await saveSettings({
      ...initial,
      themeMode: "light",
      density: "compact",
    });
    expect(updated.themeMode).toBe("light");
    expect(updated.density).toBe("compact");
    expect((await getSettings()).themeMode).toBe("light");
  });

  it("supports game CRUD, profile creation, and non-destructive removal", async () => {
    const games = await getGames();
    expect(games.length).toBeGreaterThanOrEqual(5);

    const added = await upsertGame({
      id: "test-game",
      name: "Test Game",
      savePaths: ["/tmp/saves/test-game"],
      processNames: ["testgame"],
      activeProfile: "Default",
      profiles: ["Default"],
      isCustomGame: true,
      isUserCustomized: true,
      steamAppId: null,
      customCoverPath: null,
    });
    expect(added.id).toBe("test-game");

    const withProfile = await createProfile("test-game", "Challenge");
    expect(withProfile.profiles).toContain("Challenge");
    expect(withProfile.activeProfile).toBe("Challenge");

    const switched = await setActiveProfile("test-game", "Default");
    expect(switched.activeProfile).toBe("Default");

    await removeGame("test-game");
    const afterRemove = await getGames();
    expect(afterRemove.find((g) => g.id === "test-game")).toBeUndefined();
  });

  it("triggers deterministic lock warning and clears on retry", async () => {
    const first = await precheckBackup("baldurs-gate-3", "Default");
    expect(first.status).toBe("Locked");
    expect(first.lockReport?.runningProcesses).toContain("bg3_dx11.exe");

    const retry = await precheckBackup("baldurs-gate-3", "Default");
    expect(retry.status).toBe("Ready");
  });

  it("triggers duplicate detection and allows force duplicate backup with progress events", async () => {
    const check = await precheckBackup("hollow-knight", "Default");
    expect(check.status).toBe("DuplicateDetected");
    expect(check.latestSnapshotId).toBeTruthy();

    const events: ProgressEvent[] = [];
    const snap = await createBackup(
      "hollow-knight",
      "Default",
      "Forced backup",
      true,
      "op-test-1",
      (evt) => events.push(evt)
    );
    expect(events.length).toBeGreaterThan(0);
    expect(snap.metadata.note).toBe("Forced backup");

    const renamed = await updateSnapshotNote(snap.zipPath, "Updated note");
    expect(renamed.metadata.note).toBe("Updated note");

    const sandbox = await restoreToSandbox(
      "hollow-knight",
      snap.zipPath,
      "op-sandbox",
      () => {}
    );
    expect(sandbox.sandboxDir).toContain("_SandboxRestore");
    expect(sandbox.restoredFiles).toBe(snap.metadata.fileCount);

    await restoreSnapshot("hollow-knight", snap.zipPath, "op-restore", () => {});
    const afterRestore = await listSnapshots("hollow-knight", "Default");
    expect(afterRestore[0].metadata.isPreRestore).toBe(true);

    await deleteSnapshot(snap.zipPath);
    const afterDelete = await listSnapshots("hollow-knight", "Default");
    expect(afterDelete.find((s) => s.zipPath === snap.zipPath)).toBeUndefined();
  });

  it("updates manifest metadata", async () => {
    const res = await updateManifest();
    expect(res.gameCount).toBeGreaterThan(10000);
    expect(res.updatedAtUtc).toBeTruthy();
  });
});
