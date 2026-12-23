import { History } from "lucide-react";
import type { GameEntry, ProgressEvent, SnapshotInfo } from "../../types/ipc";
import { EmptyState } from "../common/EmptyState";
import { BackupActionBar } from "./BackupActionBar";
import { HeroHeader } from "./HeroHeader";
import { ProfileBar } from "./ProfileBar";
import { SnapshotRow } from "./SnapshotRow";

interface GameDetailViewProps {
  game: GameEntry;
  coverUrl: string | null | undefined;
  snapshots: SnapshotInfo[];
  loadingSnapshots: boolean;
  note: string;
  onNoteChange: (value: string) => void;
  busy: boolean;
  progress: ProgressEvent | null;
  progressLabel: string | null;
  onCancelOperation: () => void;
  onOpenFolder: (path: string) => void;
  onEditGame: (game: GameEntry) => void;
  onRemoveGame: (game: GameEntry) => void;
  onSelectProfile: (profileName: string) => void;
  onCreateProfile: (profileName: string) => Promise<void>;
  onBackup: () => void;
  onRevealInFolder: (snapshot: SnapshotInfo) => void;
  onRestore: (snapshot: SnapshotInfo) => void;
  onSandboxRestore: (snapshot: SnapshotInfo) => void;
  onEditSnapshotNote: (snapshot: SnapshotInfo, note: string | null) => Promise<void>;
  onDeleteSnapshot: (snapshot: SnapshotInfo) => void;
}

export function GameDetailView({
  game,
  coverUrl,
  snapshots,
  loadingSnapshots,
  note,
  onNoteChange,
  busy,
  progress,
  progressLabel,
  onCancelOperation,
  onOpenFolder,
  onEditGame,
  onRemoveGame,
  onSelectProfile,
  onCreateProfile,
  onBackup,
  onRevealInFolder,
  onRestore,
  onSandboxRestore,
  onEditSnapshotNote,
  onDeleteSnapshot,
}: GameDetailViewProps) {
  return (
    <div className="detail">
      <HeroHeader
        game={game}
        coverUrl={coverUrl}
        onOpenFolder={onOpenFolder}
        onEditGame={onEditGame}
        onRemoveGame={onRemoveGame}
      />

      <div className="detail__inner">
        <ProfileBar
          profiles={game.profiles}
          activeProfile={game.activeProfile}
          onSelectProfile={onSelectProfile}
          onCreateProfile={onCreateProfile}
        />

        <BackupActionBar
          note={note}
          onNoteChange={onNoteChange}
          onBackup={onBackup}
          busy={busy}
          progress={progress}
          progressLabel={progressLabel}
          onCancel={onCancelOperation}
        />

        <section className="snap-section" aria-label="Snapshots">
          <div className="snap-head">
            <span>
              Snapshots{" "}
              <span className="tnum" style={{ opacity: 0.75 }}>
                ({snapshots.length})
              </span>
            </span>
            <span>{game.activeProfile}</span>
          </div>

          {loadingSnapshots ? (
            <div style={{ padding: "24px 12px", fontSize: "12px", color: "var(--text-tertiary)" }}>
              Loading snapshots…
            </div>
          ) : snapshots.length === 0 ? (
            <EmptyState
              icon={<History size={20} />}
              title="No snapshots yet"
              description={`Back up "${game.name}" under the ${game.activeProfile} profile to create your first protected restore point.`}
            />
          ) : (
            <div className="snap-list" role="list">
              {snapshots.map((snap, idx) => (
                <SnapshotRow
                  key={snap.zipPath}
                  snapshot={snap}
                  isLatest={idx === 0}
                  disabled={busy}
                  onRevealInFolder={onRevealInFolder}
                  onRestore={onRestore}
                  onSandboxRestore={onSandboxRestore}
                  onEditNote={onEditSnapshotNote}
                  onDelete={onDeleteSnapshot}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
