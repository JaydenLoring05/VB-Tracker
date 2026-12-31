"use client";


import { useProfile } from "@/hooks/useProfile";

export function TrainingGoals() {
  const { loading, profile } = useProfile();
  const goals = profile?.training_goals ?? [];
  // Only goals the athlete picked: no goals means no panel, not someone else's.
  if (!loading && goals.length === 0) return null;

  return (
    <div className="panel">
      <h2>
        Training Goals
      </h2>

      {loading ? (
        <p className="muted">Loading...</p>
      ) : (
        goals.map((goal) => <p key={goal}>{goal}</p>)
      )}
    </div>
  );
}
