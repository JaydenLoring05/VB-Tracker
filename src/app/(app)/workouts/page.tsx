import { PhaseSummary } from "@/components/workouts/PhaseSummary";
import { PlanTabs } from "@/components/workouts/PlanTabs";
import { WeekSelector } from "@/components/workouts/WeekSelector";
import { WorkoutGrid } from "@/components/workouts/WorkoutGrid";

import "@/styles/workouts.css";

export default function WorkoutsPage() {
  return (
    <>
      <PlanTabs current="/workouts" />
      <WeekSelector />
      <WorkoutGrid />

      <div style={{ marginTop: 24 }}>
        <PhaseSummary />
      </div>
    </>
  );
}
