"use client";


import { useWorkoutProgress } from "@/hooks/useWorkoutProgress";
import { useTodayName } from "@/hooks/useToday";
import { countAdaptations } from "@/lib/trainingProfile";

import { DayCard } from "./DayCard";
import { TrainingProfileCard } from "./TrainingProfileCard";

export function WorkoutGrid() {
  const today = useTodayName();
  const { workoutDays } = useWorkoutProgress();

  return (
    <section id="workouts">
      <TrainingProfileCard adaptedCount={countAdaptations(workoutDays)} />

      <h2>
        This week
      </h2>

      <p className="muted">
        Tap a day to see it.
      </p>

      <div className="workout-grid">
        {workoutDays.map((day) => (
          <DayCard key={day.day} day={day} isToday={day.day === today} />
        ))}
      </div>
    </section>
  );
}
