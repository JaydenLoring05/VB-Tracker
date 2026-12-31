"use client";

import { FormEvent, useState } from "react";

import "@/styles/first-run.css";

export function TeamSetup({
  onCreateTeam,
  onJoinTeam,
  error,
  notice
}: {
  onCreateTeam: (name: string) => Promise<boolean>;
  onJoinTeam: (code: string) => Promise<boolean>;
  error: string | null;
  notice?: string | null;
}) {
  const [teamName, setTeamName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    if (!teamName.trim() || isCreating) return;

    setIsCreating(true);
    await onCreateTeam(teamName.trim());
    setIsCreating(false);
  }

  async function handleJoin(event: FormEvent) {
    event.preventDefault();
    if (!inviteCode.trim() || isJoining) return;

    setIsJoining(true);
    await onJoinTeam(inviteCode.trim());
    setIsJoining(false);
  }

  return (
    <div className="team-setup lower-grid">
      {notice && (
        <div className="empty-state team-setup-notice">
          <p className="muted">{notice}</p>
        </div>
      )}
      <div className="team-setup-intro">
        <h1>Join or create a team</h1>
      </div>

      <div className="panel">
        <h2>
          I have an invite code
        </h2>
        <p className="muted">Enter the 6-character code from your coach. They&apos;ll see your check-ins and training.</p>

        <form className="team-form" onSubmit={handleJoin}>
          <input
            aria-label="Invite code"
            autoComplete="off"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            placeholder="Invite code"
            maxLength={6}
          />
          <button type="submit" disabled={!inviteCode.trim() || isJoining}>
            {isJoining ? "Joining…" : "Join Team"}
          </button>
        </form>
      </div>

      <div className="panel">
        <h2>
          I coach a team
        </h2>
        <p className="muted">
          Create a team, then share its code with your athletes.
        </p>

        <form className="team-form" onSubmit={handleCreate}>
          <input
            aria-label="Team name"
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
            placeholder="Team name, ex: Varsity Girls"
          />
          <button type="submit" disabled={!teamName.trim() || isCreating}>
            {isCreating ? "Creating…" : "Create Team"}
          </button>
        </form>
      </div>

      {error && (
        <div className="empty-state team-setup-error" role="alert">
          <p className="muted">{error}</p>
        </div>
      )}
    </div>
  );
}
