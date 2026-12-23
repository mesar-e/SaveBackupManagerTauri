import { useState, type FormEvent } from "react";
import { Check, Plus, X } from "lucide-react";

interface ProfileBarProps {
  profiles: string[];
  activeProfile: string;
  onSelectProfile: (profileName: string) => void;
  onCreateProfile: (profileName: string) => Promise<void>;
}

export function ProfileBar({
  profiles,
  activeProfile,
  onSelectProfile,
  onCreateProfile,
}: ProfileBarProps) {
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onCreateProfile(trimmed);
      setDraft("");
      setCreating(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="profile-bar" role="tablist" aria-label="Save profiles">
      {profiles.map((profile) => {
        const isActive = profile === activeProfile;
        return (
          <button
            key={profile}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`profile-pill ${isActive ? "is-active" : ""}`}
            onClick={() => onSelectProfile(profile)}
          >
            {profile}
          </button>
        );
      })}

      {creating ? (
        <form className="profile-inline-form" onSubmit={handleSubmit}>
          <input
            type="text"
            className="input"
            aria-label="New profile name"
            placeholder="e.g. Modded, NG+"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setCreating(false);
                setDraft("");
              }
            }}
          />
          <button
            type="submit"
            className="tb-btn"
            aria-label="Create profile"
            disabled={!draft.trim() || submitting}
          >
            <Check size={14} />
          </button>
          <button
            type="button"
            className="tb-btn"
            aria-label="Cancel new profile"
            onClick={() => {
              setCreating(false);
              setDraft("");
            }}
          >
            <X size={14} />
          </button>
        </form>
      ) : (
        <button
          type="button"
          className="profile-pill profile-pill--add"
          onClick={() => setCreating(true)}
        >
          <Plus size={12} />
          New Profile
        </button>
      )}
    </div>
  );
}
