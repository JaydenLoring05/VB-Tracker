import { applyStartingProgram, startingProgramKeyForPosition } from "@/lib/positionProgram";
import { firstWorkoutDay } from "@/lib/firstWorkout";
import { getWorkoutDays } from "@/data/workoutPlan";
import { levelForYearsLifting, YEARS_LIFTING, type YearsLifting } from "@/lib/onboardingQuiz";
import { bestMarksByExercise, detectPersonalRecord, personalRecordEntry, type HistoricalSet } from "@/lib/personalRecord";
import { resolveWorkoutDays } from "@/lib/programResolution";
import { parseTrainingProfile, type AgeGroup, type InjuryArea, type TrainingProfile } from "@/lib/trainingProfile";
import type { WorkoutDay, WorkoutSession, WorkoutSet } from "@/types";

/**
 * Workout 1 before sign-up (B-20). A visitor answers three questions on /try
 * and trains; the workout stays in this browser until they make an account,
 * then TryWorkoutSaver writes it to that account. Pure helpers, so every rule
 * is tested. Reading and writing the browser's copy is in tryWorkoutStorage.ts.
 */

/** Every new athlete starts in week 1. */
export const TRY_WEEK = 1;

/** A workout nobody saved is forgotten after a week, so it can't land on a stranger's account much later. */
export const TRY_WORKOUT_KEPT_MS = 7 * 24 * 60 * 60 * 1000;

export const TRY_POSITIONS = ["Outside Hitter", "Middle Blocker", "Opposite", "Setter", "Libero/DS"] as const;

export type TryAnswers = {
  position: string;
  ageGroup: AgeGroup;
  yearsLifting: YearsLifting;
  injuries: InjuryArea[];
};

export type TryWorkout = {
  answers: TryAnswers;
  session: WorkoutSession;
  sets: WorkoutSet[];
  /** They asked to keep it: tapped Save, or made an account in this browser. */
  saveRequested: boolean;
  /** Already on an account. Kept a little longer so setup can reuse the answers. */
  saved: boolean;
};

export function tryTrainingProfile(answers: TryAnswers): TrainingProfile {
  return {
    level: levelForYearsLifting(answers.yearsLifting),
    injuries: answers.injuries,
    ageGroup: answers.ageGroup,
    weekly: {}
  };
}

/** The same week 1 the athlete's account will show, from the same position program. */
export function tryPlan(answers: TryAnswers): WorkoutDay[] {
  const program = applyStartingProgram(null, startingProgramKeyForPosition(answers.position));
  return resolveWorkoutDays(getWorkoutDays(TRY_WEEK), TRY_WEEK, program, {}, tryTrainingProfile(answers));
}

/** Today's workout, or the week's first one when the plan rests today: what a new account gets too (B-19). */
export function tryWorkoutDay(answers: TryAnswers, today: string): WorkoutDay | null {
  const days = tryPlan(answers);
  return (
    firstWorkoutDay({ days, today, dataLoaded: true, finishedWorkouts: 0 }) ??
    days.find((day) => day.day === today && !day.rest && day.exercises.length > 0) ??
    null
  );
}

export function newTryWorkout(answers: TryAnswers, day: string, id: string, now: Date = new Date()): TryWorkout {
  const startedAt = now.toISOString();
  return {
    answers,
    session: {
      id,
      week: TRY_WEEK,
      day,
      started_at: startedAt,
      ended_at: null,
      duration_seconds: null,
      active_seconds: 0,
      resumed_at: startedAt,
      rpe: null
    },
    sets: [],
    saveRequested: false,
    saved: false
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isDate = (value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));
const isNumberOrNull = (value: unknown) => value == null || (typeof value === "number" && Number.isFinite(value));

function isSet(value: unknown): value is WorkoutSet {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.exercise === "string" &&
    typeof value.set_number === "number" &&
    isNumberOrNull(value.weight) &&
    isNumberOrNull(value.reps) &&
    isNumberOrNull(value.seconds) &&
    isDate(value.created_at)
  );
}

/** The stored workout, or null when there is none, it is malformed, or it is more than a week old. */
export function parseTryWorkout(raw: string | null, now: number = Date.now()): TryWorkout | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(value) || !isRecord(value.answers) || !isRecord(value.session) || !Array.isArray(value.sets)) return null;

  const { answers, session } = value;
  if (!TRY_POSITIONS.some((position) => position === answers.position)) return null;
  if (!YEARS_LIFTING.some((option) => option.value === answers.yearsLifting)) return null;
  const { ageGroup, injuries } = parseTrainingProfile(answers);
  if (!ageGroup) return null;

  if (typeof session.id !== "string" || typeof session.day !== "string" || session.week !== TRY_WEEK) return null;
  if (!isDate(session.started_at) || (session.ended_at != null && !isDate(session.ended_at))) return null;
  if (now - Date.parse(session.started_at) > TRY_WORKOUT_KEPT_MS) return null;
  if (!value.sets.every(isSet)) return null;

  return {
    answers: {
      position: answers.position as string,
      yearsLifting: answers.yearsLifting as YearsLifting,
      ageGroup,
      injuries
    },
    session: session as unknown as WorkoutSession,
    sets: value.sets,
    saveRequested: value.saveRequested === true,
    saved: value.saved === true
  };
}

/** True when there is something to put on an account and the visitor asked for that. */
export function readyToSave(workout: TryWorkout | null): workout is TryWorkout {
  return workout !== null && workout.saveRequested && !workout.saved && workout.sets.length > 0;
}

/**
 * The rows for the new account. The ids were made in the browser, so trying
 * again after a dropped connection can't save the workout twice. A workout
 * that isn't finished stays open, and shows as "Workout in progress".
 */
export function tryWorkoutRows(workout: TryWorkout, userId: string) {
  const { session, sets } = workout;
  return {
    session: {
      id: session.id,
      user_id: userId,
      week: session.week,
      day: session.day,
      started_at: session.started_at,
      ended_at: session.ended_at,
      duration_seconds: session.duration_seconds,
      active_seconds: session.active_seconds,
      resumed_at: null,
      rpe: session.rpe
    },
    sets: sets.map((set) => ({
      id: set.id,
      session_id: session.id,
      user_id: userId,
      exercise: set.exercise,
      set_number: set.set_number,
      weight: set.weight,
      reps: set.reps,
      seconds: set.seconds ?? null,
      created_at: set.created_at
    }))
  };
}

/** One personal record per exercise, for its best set, if it beats what the account already has. */
export function tryWorkoutRecords(sets: WorkoutSet[], earlier: HistoricalSet[]) {
  const before = bestMarksByExercise(earlier);
  const marks = bestMarksByExercise(sets);
  return [...new Set(sets.map((set) => set.exercise))].flatMap((exercise) => {
    const best = sets.find(
      (set) =>
        set.exercise === exercise &&
        (exercise in marks.maxWeight
          ? set.weight === marks.maxWeight[exercise]
          : set.weight == null && set.seconds != null && set.seconds === marks.maxSeconds[exercise])
    );
    if (!best) return [];
    const seconds = best.seconds ?? null;
    const kind = detectPersonalRecord({
      weight: best.weight,
      seconds,
      previousMaxWeight: before.maxWeight[exercise],
      previousMaxSeconds: before.maxSeconds[exercise]
    });
    return kind ? [personalRecordEntry(kind, { ...best, seconds })] : [];
  });
}
