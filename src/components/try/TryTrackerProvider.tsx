"use client";

import { useMemo } from "react";

import { emptyStats, TrackerContext, type TrackerContextValue } from "@/context/TrackerContext";
import { applyStartingProgram, startingProgramKeyForPosition } from "@/lib/positionProgram";
import { TRY_WEEK } from "@/lib/tryWorkout";

const nothing = () => {};
const notSaved = async () => false;

/**
 * The TrackerContext Workout Mode reads, for a visitor with no account: week 1
 * of their position's program and nothing else. No user id, so no hook
 * under it reads from or writes to Supabase.
 */
export function TryTrackerProvider({ position, children }: { position: string; children: React.ReactNode }) {
  const value = useMemo<TrackerContextValue>(() => {
    const startingProgram = startingProgramKeyForPosition(position);
    return {
      userId: "",
      week: TRY_WEEK,
      setWeek: nothing,
      programStartDate: null,
      setProgramStartDate: notSaved,
      checked: {},
      toggleExercise: nothing,
      setExerciseChecked: nothing,
      stats: emptyStats,
      setStats: nothing,
      history: [],
      saveStats: nothing,
      clearStats: nothing,
      calendarEvents: [],
      addGame: nothing,
      removeGame: nothing,
      selectedFilter: "All",
      setSelectedFilter: nothing,
      selectedLevel: "All",
      setSelectedLevel: nothing,
      exerciseSearch: "",
      setExerciseSearch: nothing,
      expandedExercises: {},
      toggleExerciseCard: nothing,
      setExpandedExercises: nothing,
      workoutLogs: {},
      updateWorkoutLog: nothing,
      workoutNotes: {},
      updateWorkoutNote: nothing,
      prs: [],
      addPR: nothing,
      deletePR: nothing,
      substitutions: {},
      setSubstitution: nothing,
      clearSubstitution: nothing,
      teamOverride: applyStartingProgram(null, startingProgram),
      startingProgram,
      setStartingProgram: notSaved,
      workoutStreak: 0,
      workoutDates: [],
      dataLoaded: true,
      syncError: null,
      syncRetry: null,
      reportSyncError: nothing,
      retrySyncError: nothing,
      clearSyncError: nothing,
      loadError: false,
      reloadData: nothing
    };
  }, [position]);

  return <TrackerContext.Provider value={value}>{children}</TrackerContext.Provider>;
}
