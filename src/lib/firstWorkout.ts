import type { WorkoutDay } from "@/types";

/**
 * Workout 1 for an athlete who has never finished one (B-19). A new athlete
 * whose plan rests today would otherwise find nothing to do on the day they
 * joined, so they get the first training day of their week instead.
 *
 * Null when today is already a training day (today's workout is their first
 * one), when they have trained before, on a game day or the day before one,
 * and until their account has loaded.
 */
export function firstWorkoutDay(input: {
  days: WorkoutDay[];
  /** Weekday name, or "" before the browser knows it. */
  today: string;
  /** False until the athlete's plan and finished workouts have been read. */
  dataLoaded: boolean;
  finishedWorkouts: number;
  /** Today is a game day, or the day before one: legs stay fresh. */
  gameSoon?: boolean;
}): WorkoutDay | null {
  const { days, today, dataLoaded, finishedWorkouts, gameSoon } = input;
  if (!dataLoaded || !today || finishedWorkouts > 0 || gameSoon) return null;
  const todayPlan = days.find((day) => day.day === today);
  if (todayPlan && trains(todayPlan)) return null;
  return days.find(trains) ?? null;
}

function trains(day: WorkoutDay): boolean {
  return !day.rest && day.exercises.length > 0;
}
