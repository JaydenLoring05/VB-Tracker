import { useMemo } from "react";

import { useTrackerContext } from "@/context/TrackerContext";
import { getWorkoutDays } from "@/data/workoutPlan";
import { useTeam } from "@/hooks/useTeam";
import { useTeamCalendar } from "@/hooks/useTeamCalendar";
import { useTodayISO } from "@/hooks/useToday";
import { useTrainingProfile } from "@/hooks/useTrainingProfile";
import { doneEvents, plannedEvents } from "@/lib/personalCalendar";
import { resolveWorkoutDays } from "@/lib/programResolution";
import { addDays, programWeekOn } from "@/lib/programSchedule";
import { computeTrainingLoad, TRAINING_LOAD_WINDOW_DAYS } from "@/lib/trainingLoad";
import type { WorkoutDay } from "@/types";

const PREVIEW_DAYS = 14;
const LAST_PLAN_WEEK = 20;

export type CalendarPreviewEvent = {
  id: string;
  title: string;
  type: string;
  source: "personal" | "team";
};

export function useCalendar() {
  const {
    calendarEvents,
    addGame,
    removeGame,
    dataLoaded,
    workoutDates,
    week,
    programStartDate,
    teamOverride,
    substitutions
  } = useTrackerContext();
  const { profile } = useTrainingProfile();
  // Reused as-is: useTeam() already resolves "the caller's team" for both
  // roles, so an athlete gets their one team back here with no new fetch
  // logic. useTeamCalendar() is read-only for non-coaches under RLS.
  const { activeTeam } = useTeam();
  const { events: teamEvents } = useTeamCalendar(activeTeam);

  // Empty on the server and during hydration, then the browser's dates (B-08).
  const today = useTodayISO();

  const calendarPreview = useMemo(() => {
    // Wait for the athlete's own plan, or a stranger's week would flash first.
    if (!today || !dataLoaded) return [];
    const dates = Array.from({ length: PREVIEW_DAYS }, (_, index) => addDays(today, index));

    const byWeek = new Map<number, WorkoutDay[]>();
    const daysFor = (iso: string) => {
      const planWeek = Math.min(LAST_PLAN_WEEK, (programStartDate && programWeekOn(programStartDate, iso)) || week);
      const known = byWeek.get(planWeek);
      if (known) return known;
      const days = resolveWorkoutDays(getWorkoutDays(planWeek), planWeek, teamOverride, substitutions, profile);
      byWeek.set(planWeek, days);
      return days;
    };
    const personalEvents = plannedEvents({ dates, daysFor, weekly: profile.weekly ?? {}, stored: calendarEvents });

    return dates.map((iso) => {
      const date = new Date(`${iso}T12:00:00`);
      const personal: CalendarPreviewEvent[] = personalEvents
        .filter((event) => event.date === iso)
        .map((event) => ({ id: event.id, title: event.title, type: event.type, source: "personal" }));

      const team: CalendarPreviewEvent[] = teamEvents
        .filter((event) => event.date === iso)
        .map((event) => ({ id: event.id, title: event.title, type: event.type, source: "team" }));

      return {
        iso,
        day: date.toLocaleDateString("en-US", { weekday: "short" }),
        number: date.getDate(),
        events: [...team, ...personal]
      };
    });
  }, [calendarEvents, teamEvents, today, dataLoaded, week, programStartDate, teamOverride, substitutions, profile]);

  // What was really done, plus the team calendar; see src/lib/trainingLoad.ts for
  // the weights and how a session on both calendars is counted once.
  const trainingLoad = useMemo(() => {
    if (!today) return 0;
    const dates = Array.from({ length: TRAINING_LOAD_WINDOW_DAYS + 1 }, (_, index) => addDays(today, -index));
    return computeTrainingLoad({
      personal: doneEvents({ dates, workoutDates, weekly: profile.weekly ?? {}, stored: calendarEvents }),
      team: teamEvents,
      today
    });
  }, [calendarEvents, teamEvents, today, workoutDates, profile.weekly]);

  return {
    addGame,
    removeGame,
    calendarPreview,
    trainingLoad
  };
}
