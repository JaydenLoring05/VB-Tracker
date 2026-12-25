"use client";

import { useTrackerContext } from "@/context/TrackerContext";
import { getWorkoutDays } from "@/data/workoutPlan";
import { useTodayISO } from "@/hooks/useToday";
import { useTrainingProfile } from "@/hooks/useTrainingProfile";
import { recentPRFor, weeklyCoachNote } from "@/lib/coachNote";
import { WEEKDAYS } from "@/lib/trainingProfile";
import { weekCompletion } from "@/lib/weeklyAdjust";

/** This week's coach note on Today (P-04d). */
export function CoachNote() {
  const { week, checked, prs, workoutDates } = useTrackerContext();
  const { weekAdjust } = useTrainingProfile();
  const today = useTodayISO();

  const lastWeek = week - 1;
  const planned = lastWeek >= 1 ? getWorkoutDays(lastWeek).reduce((sum, day) => sum + day.exercises.length, 0) : 0;
  const note = weeklyCoachNote({
    week,
    deload: weekAdjust.deload,
    repeatWeek: weekAdjust.repeatWeek,
    completionLastWeek: lastWeek >= 1 ? weekCompletion(checked ?? {}, lastWeek, planned) : null,
    gameDays: WEEKDAYS.filter((day) => weekAdjust.days[day] === "game"),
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
