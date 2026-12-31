"use client";

import Link from "next/link";

import { TeamReadyChecklist } from "@/components/coach/TeamReadyChecklist";
import { useDemo } from "@/context/DemoContext";
import { useCoachRoster } from "@/hooks/useCoachRoster";
import { useProfile } from "@/hooks/useProfile";
import { useTeam } from "@/hooks/useTeam";
import { Team } from "@/types";

import "@/styles/first-run.css";

function CoachSetup({ team }: { team: Team }) {
  const { loading, roster } = useCoachRoster(team);
  return <TeamReadyChecklist team={team} roster={roster} rosterLoading={loading} />;
}

/** Accounts that skipped setup have no role or position saved yet: send them back to it. */
function FinishSetup() {
  const { loading, profile } = useProfile();
  if (loading || profile?.position || profile?.competitive_level) return null;

  return (
    <section className="panel" aria-labelledby="finish-setup-title">
      <div className="nudge-row">
        <div>
          <h2 id="finish-setup-title">Finish setting up</h2>
          <p className="muted">A few taps and the plan fits you. It takes about 30 seconds.</p>
        </div>

        <div className="nudge-actions">
          <Link href="/onboarding" className="button-link">
            Start setup
          </Link>
        </div>
      </div>
    </section>
  );
}

/**
 * Sits above the dashboard cards. Coaches see their setup guide until the team
 * is ready; anyone who skipped setup is pointed back to it. Joining a team is
 * part of setup and lives under More, so athletes training alone see nothing.
 */
export function TeamNudge() {
  // The public demo has no account or team to nudge about, and useTeam reads Supabase.
  if (useDemo()) return null;
  return <TeamNudgeContent />;
}

function TeamNudgeContent() {
  const { loading, teams, activeTeam, role } = useTeam();

  if (loading) return null;

  let content = null;

  if (teams.length === 0 || !activeTeam || !role) content = <FinishSetup />;
  else if (role === "coach") content = <CoachSetup team={activeTeam} />;

  if (!content) return null;

  return <div className="dashboard-nudge">{content}</div>;
}
