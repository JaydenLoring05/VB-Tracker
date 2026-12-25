"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import type { useActiveWorkoutSession } from "@/hooks/useActiveWorkoutSession";
import { activeSecondsAfterWindow } from "@/lib/activeTimeFlush";
import { bestMarksByExercise, detectPersonalRecord } from "@/lib/personalRecord";
import type { TryWorkout } from "@/lib/tryWorkout";
import { newId, writeTryWorkout } from "@/lib/tryWorkoutStorage";
import type { WorkoutSession, WorkoutSet } from "@/types";

type WorkoutSessionController = ReturnType<typeof useActiveWorkoutSession>;

/** Adds the time this screen has been open to the total, and stops the clock. */
function pause(session: WorkoutSession): WorkoutSession {
  if (!session.resumed_at) return session;
  return {
    ...session,
    active_seconds: activeSecondsAfterWindow(session.active_seconds, session.resumed_at),
    resumed_at: null
  };
}

/**
 * A visitor's Workout Mode session on /try (B-20): the same shape as
 * useActiveWorkoutSession, kept in this browser instead of Supabase. Every
 * change is written straight away, so a refresh or a closed tab loses nothing.
 */
export function useTryWorkoutSession(initial: TryWorkout): WorkoutSessionController & { workout: TryWorkout } {
  // Time away from the page isn't training time, so a reopened workout starts a new window.
  const [workout, setWorkout] = useState<TryWorkout>(() => ({
    ...initial,
    session: initial.session.ended_at ? initial.session : { ...initial.session, resumed_at: new Date().toISOString() }
  }));
  // The latest value for the page-hide handler, and for two taps in the same frame.
  const latest = useRef(workout);

  function update(change: (current: TryWorkout) => TryWorkout) {
    latest.current = change(latest.current);
    writeTryWorkout(latest.current);
    setWorkout(latest.current);
  }

  const finished = workout.session.ended_at !== null;
  useEffect(() => {
    if (finished) return;
    const setSession = (change: (session: WorkoutSession) => WorkoutSession) =>
      update((current) => ({ ...current, session: change(current.session) }));

    function handleVisibilityChange() {
      if (document.visibilityState === "hidden") setSession(pause);
      else setSession((session) => ({ ...session, resumed_at: new Date().toISOString() }));
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [finished]);

  const previousSets = useMemo(() => ({}), []);
  // A visitor has no earlier workout, so there is no "last time" to build a target from.
  const lastSessionSets = useMemo(() => ({}), []);
  const estimatedMax = useMemo(() => ({}), []);

  async function logSet(exercise: string, weight: number | null, reps: number | null, seconds: number | null = null) {
    const { sets, session } = latest.current;
    const best = bestMarksByExercise(sets);
    const isNewPR =
      detectPersonalRecord({
        weight,
        seconds,
        previousMaxWeight: best.maxWeight[exercise],
        previousMaxSeconds: best.maxSeconds[exercise]
      }) !== null;
    const set: WorkoutSet = {
      id: newId(),
      session_id: session.id,
      exercise,
      set_number: sets.filter((item) => item.exercise === exercise).length + 1,
      weight,
      reps,
      seconds,
      created_at: new Date().toISOString()
    };
    update((current) => ({ ...current, sets: [...current.sets, set] }));
    return { set, isNewPR };
  }

  function deleteSet(setId: string) {
    update((current) => ({ ...current, sets: current.sets.filter((set) => set.id !== setId) }));
  }

  async function finishWorkout(_exercisesInDay: string[]) {
    update((current) => {
      const session = pause(current.session);
      return {
        ...current,
        session: { ...session, ended_at: new Date().toISOString(), duration_seconds: session.active_seconds }
      };
    });
    return { durationSeconds: latest.current.session.active_seconds };
  }

  async function updateSessionRPE(rpe: number) {
    update((current) => ({ ...current, session: { ...current.session, rpe } }));
    return true;
  }

  return {
    workout,
    loading: false,
    notFound: false,
    loadError: false,
    retryLoad: () => {},
    session: workout.session,
    sets: workout.sets,
    previousSets,
    lastSessionSets,
    previousLoaded: true,
    estimatedMax,
    logSet,
    deleteSet,
    finishWorkout,
    updateSessionRPE
  };
}
