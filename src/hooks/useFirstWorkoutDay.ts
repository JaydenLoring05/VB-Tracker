"use client";

import { useTrackerContext } from "@/context/TrackerContext";
import { useTodayName } from "@/hooks/useToday";
import { useTrainingProfile } from "@/hooks/useTrainingProfile";
import { firstWorkoutDay } from "@/lib/firstWorkout";
import type { Weekday } from "@/lib/trainingProfile";
import type { WorkoutDay } from "@/types";

/** The workout to offer a brand-new athlete on a rest day, or null. See firstWorkoutDay. */
export function useFirstWorkoutDay(days: WorkoutDay[]): WorkoutDay | null {
  const { dataLoaded, workoutDates } = useTrackerContext();
  const { weekAdjust } = useTrainingProfile();
  const today = useTodayName();
  const context = today ? weekAdjust.days[today as Weekday] : undefined;
  return firstWorkoutDay({
    days,
    today,
    dataLoaded,
    finishedWorkouts: workoutDates.length,
    gameSoon: context === "game" || context === "preGame"
  });
}
