import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CoverArt } from "./library/CoverArt";
import { SnapshotRow } from "./detail/SnapshotRow";
import { stripVerbatimPrefix } from "../lib/ipc";
import type { SnapshotInfo } from "../types/ipc";

const SAMPLE_SNAPSHOT: SnapshotInfo = {
  zipPath: "C:\\Backups\\EldenRing\\Default\\2026-12-22_14-12-09.zip",
  compressedBytes: 4_096_000,
  metadata: {
    schemaVersion: 1,
    snapshotId: "2026-12-22_14-12-09",
    gameId: "elden-ring",
    gameName: "ELDEN RING",
    profileName: "Default",
    createdAtUtc: "2026-12-22T14:12:09Z",
    contentHash: "abc123",
    fileCount: 3,
    uncompressedBytes: 12_000_000,
    note: "Before boss fight",
    isPreRestore: false,
    slots: [{ index: 0, originalPath: "C:\\Saves\\EldenRing" }],
  },
};

describe("M6 UI regressions & features", () => {
  it("resets CoverArt failed state when src prop changes", () => {
    const { container, rerender } = render(
      <CoverArt name="ELDEN RING" seed="elden-ring" src="http://invalid/a.jpg" />
    );

    const firstImg = container.querySelector("img");
    expect(firstImg).toBeTruthy();
    fireEvent.error(firstImg!);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".cover-art__initials")).toBeTruthy();

    rerender(
      <CoverArt name="Cyberpunk 2077" seed="cyberpunk-2077" src="http://valid/b.jpg" />
    );
    const secondImg = container.querySelector("img");
    expect(secondImg).toBeTruthy();
    expect(secondImg?.getAttribute("src")).toBe("http://valid/b.jpg");
  });

  it("invokes onRevealInFolder when clicking Reveal Backup in Folder", () => {
    const onReveal = vi.fn();
    render(
      <SnapshotRow
        snapshot={SAMPLE_SNAPSHOT}
        isLatest
        disabled={false}
        onRevealInFolder={onReveal}
        onRestore={vi.fn()}
        onSandboxRestore={vi.fn()}
        onEditNote={vi.fn().mockResolvedValue(undefined)}
        onDelete={vi.fn()}
      />
    );

    const btn = screen.getByRole("button", { name: "Reveal backup in folder" });
    fireEvent.click(btn);
    expect(onReveal).toHaveBeenCalledTimes(1);
    expect(onReveal).toHaveBeenCalledWith(SAMPLE_SNAPSHOT);
  });

  it("strips Windows verbatim prefixes in frontend IPC helper", () => {
    expect(stripVerbatimPrefix("\\\\?\\C:\\Users\\Test\\cover.jpg")).toBe(
      "C:\\Users\\Test\\cover.jpg"
    );
    expect(stripVerbatimPrefix("\\\\?\\UNC\\server\\share\\cover.jpg")).toBe(
      "\\\\server\\share\\cover.jpg"
    );
    expect(stripVerbatimPrefix("C:\\Plain\\cover.jpg")).toBe(
      "C:\\Plain\\cover.jpg"
    );
  });
});
