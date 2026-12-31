import { weekdayName } from "@/lib/programSchedule";
import type { WeeklySchedule } from "@/lib/trainingProfile";
import type { CalendarEvent, WorkoutDay } from "@/types";

/**
 * The athlete's own calendar, worked out from what is true instead of stored
 * (B-22): training days from the plan they're on, practice days from their
 * regular week, and the games they added. New accounts used to be given 28
 * days of made-up workouts and practices that matched nobody's plan. Those
 * rows are still in the table for older accounts, so only games are read.
 */
export function plannedEvents({
  dates,
  daysFor,
  weekly,
  stored
}: {
  /** Local dates, YYYY-MM-DD. */
  dates: string[];
  /** The resolved plan for the week a date falls in. */
  daysFor: (iso: string) => WorkoutDay[];
  weekly: WeeklySchedule;
  stored: CalendarEvent[];
}): CalendarEvent[] {
  const games = stored.filter((event) => event.type === "game" && dates.includes(event.date));

  const planned = dates.flatMap((iso): CalendarEvent[] => {
    const name = weekdayName(iso);
    const day = daysFor(iso).find((item) => item.day === name);
    const events: CalendarEvent[] = [];
    if (weekly[name] === "practice") events.push({ id: `practice-${iso}`, date: iso, type: "practice", title: "Practice" });
    if (day && !day.rest && day.exercises.length > 0) {
      events.push({ id: `workout-${iso}`, date: iso, type: "workout", title: day.title });
    }
    return events;
  });

  return [...games, ...planned];
}

/** What the athlete has really done, for training load: finished workouts, practice days and games. */
export function doneEvents({
  dates,
  workoutDates,
  weekly,
  stored
}: {
  dates: string[];
  workoutDates: string[];
  weekly: WeeklySchedule;
  stored: CalendarEvent[];
}): Pick<CalendarEvent, "date" | "type">[] {
  return [
    ...stored.filter((event) => event.type === "game"),
    ...dates.filter((iso) => weekly[weekdayName(iso)] === "practice").map((date) => ({ date, type: "practice" as const })),
    ...dates.filter((iso) => workoutDates.includes(iso)).map((date) => ({ date, type: "workout" as const }))
  ];
}
