"use client";

import { useTrackerContext } from "@/context/TrackerContext";
import { planIsFinished } from "@/lib/programSchedule";
import { todayISO } from "@/lib/storage";
import { getWorkoutDays } from "@/data/workoutPlan";
import { useTodayISO, useTodayName } from "@/hooks/useToday";
import { useTrainingProfile } from "@/hooks/useTrainingProfile";
import { recentPRFor, weeklyCoachNote } from "@/lib/coachNote";
import { resolveWorkoutDays } from "@/lib/programResolution";
import { WEEKDAYS, type Weekday } from "@/lib/trainingProfile";
import { REPEAT_BELOW, weekCompletion } from "@/lib/weeklyAdjust";

/** This week's coach note on Today (P-04d). */
export function CoachNote() {
  const { week, checked, prs, workoutDates, dataLoaded, loadError, teamOverride, programStartDate } = useTrackerContext();
  const { weekAdjust } = useTrainingProfile();
  const today = useTodayISO();
  const todayName = useTodayName();

  // Before the athlete's data arrives (or if it never does), nothing here
  // would be about them: an athlete in week 14 must not read the week 1 note.
  if (!dataLoaded || loadError) return null;

  // A coach's or a starting program has its own days, so last week is counted
  // against that program, not the 20-week plan (all seven days, as "This week" counts them).
  const ownProgram = Boolean(teamOverride?.customProgram);
  const lastWeek = week - 1;
  const planned =
    lastWeek >= 1
      ? resolveWorkoutDays(getWorkoutDays(lastWeek), lastWeek, teamOverride, {}).reduce(
          (sum, day) => sum + day.exercises.length,
          0
        )
      : 0;
  const completionLastWeek = lastWeek >= 1 ? weekCompletion(checked ?? {}, lastWeek, planned) : null;
  const todayIndex = WEEKDAYS.indexOf(todayName as Weekday);

  const note = weeklyCoachNote({
    week,
    deload: weekAdjust.deload,
    planFinished: planIsFinished(programStartDate, todayISO()),
    repeatWeek: completionLastWeek !== null && completionLastWeek < REPEAT_BELOW,
    completionLastWeek,
    // A game that has been played is no longer something to plan around.
    gameDays: WEEKDAYS.filter((day, index) => weekAdjust.days[day] === "game" && index >= todayIndex),
    today: todayName,
    ownProgram,
    recentPR: recentPRFor(prs, today),
    isNew: workoutDates.length === 0
  });

  return (
    <section className="panel coach-note" aria-labelledby="coach-note-title">
      <p className="micro micro-gold" id="coach-note-title">
        Coach note &middot; {note.title}
      </p>
      {note.lines.map((line) => (
        <p key={line} className="coach-note-line">
          {line}
        </p>
      ))}
    </section>
  );
}
