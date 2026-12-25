"use client";

import { useEffect, useState } from "react";

import { getWorkoutDays } from "@/data/workoutPlan";
import { getExerciseTarget } from "@/lib/customProgram";
import { resolveWorkoutDays } from "@/lib/programResolution";
import { useFirstWorkoutDay } from "@/hooks/useFirstWorkoutDay";
import { useStartWorkout } from "@/hooks/useStartWorkout";
import { useTrackerContext } from "@/context/TrackerContext";
import { useTrainingProfile } from "@/hooks/useTrainingProfile";
import { useTodayName } from "@/hooks/useToday";
import { clearStartTodayRequest, hasStartTodayRequest } from "@/lib/startToday";
import { countAdaptations } from "@/lib/trainingProfile";
import { TrainingProfileCard } from "@/components/workouts/TrainingProfileCard";

export function StartWorkoutScreen() {
  const { week, teamOverride, substitutions, dataLoaded, loadError } = useTrackerContext();
  const { effectiveProfile: trainingProfile } = useTrainingProfile();
  const { loading, starting, checkFailed, openSession, startWorkout, resumeWorkout } = useStartWorkout();
  const today = useTodayName();
  const [pickedDay, setSelectedDay] = useState<string | null>(null);
  // Opened from "Start Today's Workout" or "Start Workout 1": start it without a second tap.
  const [autoStart, setAutoStart] = useState(() => hasStartTodayRequest());
  const workoutDays = resolveWorkoutDays(getWorkoutDays(week), week, teamOverride, substitutions, trainingProfile);
  // A new athlete on a rest day gets their first workout picked for them (B-19).
  const firstDay = useFirstWorkoutDay(workoutDays);
  const suggestedDay = firstDay?.day ?? today;
  const selectedDay = pickedDay ?? suggestedDay;
  const day = workoutDays.find((d) => d.day === selectedDay) ?? workoutDays[0];

  // Used up as soon as the page opens, so coming back here later never starts another one.
  useEffect(() => clearStartTodayRequest(), []);

  const canAutoStart = !openSession && !checkFailed && day.day === suggestedDay && day.exercises.length > 0;
  useEffect(() => {
    // Wait for the plan too: right after joining a team it is still being read.
    if (!autoStart || loading || !today || (!dataLoaded && !loadError)) return;
    setAutoStart(false);
    if (canAutoStart) void startWorkout(suggestedDay);
    // startWorkout is new on every render; this must run once per request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, loading, today, dataLoaded, loadError, suggestedDay, canAutoStart]);

  if (autoStart || (starting && pickedDay === null)) {
    return (
      <div className="workout-mode-shell">
        <div className="panel" role="status">
          <p className="muted">Starting your workout…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="workout-mode-shell">
      {openSession && (
        <div className="panel resume-banner">
          <div>
            <h3>Workout in progress</h3>
            <p className="muted">
              {openSession.day}, week {openSession.week}. Your sets are saved. Pick up where you left off.
            </p>
          </div>
          <button onClick={resumeWorkout}>
            Continue Workout
          </button>
        </div>
      )}

      <TrainingProfileCard adaptedCount={countAdaptations(workoutDays)} />

      <div className="panel">
        <h2>{openSession ? "Or start a new workout" : "Start a Workout"}</h2>
        <p className="muted">Pick a day, then log sets as you go with a rest timer between them.</p>

        <div className="filter-row">
          {workoutDays.map((d) => (
            <button
              key={d.day}
              className={d.day === selectedDay ? "" : "ghost"}
              onClick={() => setSelectedDay(d.day)}
            >
              {d.day}
            </button>
          ))}
        </div>

        {firstDay && selectedDay === firstDay.day && (
          <p>Your plan rests today, but you don&apos;t have to wait. Here&apos;s workout 1.</p>
        )}

        <div className="workout-mode-preview">
          <h3>{day.title}</h3>
          <p className="muted">⏱ {day.minutes}</p>
          {day.adjustNote && <p className="day-adjust-note">{day.adjustNote}</p>}

          <ul>
            {day.exercises.map((exercise) => (
              <li key={exercise}>
                {exercise}: {getExerciseTarget(day, week, exercise)}
                {day.adaptNotes?.[exercise] && <span className="muted exercise-adapt-note"> ({day.adaptNotes[exercise]})</span>}
              </li>
            ))}
          </ul>
        </div>

        {day.exercises.length === 0 && <p className="muted">Rest day. Nothing to log.</p>}

        {/* With a workout in progress, Continue above is the main button. This one starts a
            second, empty session, so it is the quiet one and says so. */}
        <button
          className={openSession ? "ghost" : undefined}
          disabled={loading || starting || day.exercises.length === 0}
          onClick={() => startWorkout(selectedDay)}
        >
          {starting ? "Starting…" : openSession ? "Start a new workout" : "Start Workout"}
        </button>
      </div>
    </div>
  );
}
