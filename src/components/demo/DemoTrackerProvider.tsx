"use client";

import { useMemo } from "react";

import { emptyStats, TrackerContext, type TrackerContextValue } from "@/context/TrackerContext";
import type { DemoData } from "@/data/demoData";
import { todayISO } from "@/lib/storage";

/**
 * Feeds the real athlete-facing components a read-only TrackerContext built
 * from one sample athlete. Every setter is a no-op that raises the demo's
 * sign-up prompt, so nothing persists and nothing reaches Supabase.
 */
export function DemoTrackerProvider({
  data,
  requestSignup,
  children
}: {
  data: DemoData;
  requestSignup: (feature?: string) => void;
  children: React.ReactNode;
}) {
  const value = useMemo<TrackerContextValue>(() => {
    const { spotlight } = data;
    const history = data.statsHistory[spotlight.userId] ?? [];
    const blocked = (feature: string) => () => requestSignup(feature);

    return {
      userId: spotlight.userId,

      week: spotlight.week,
      setWeek: blocked("Changing weeks"),
      programStartDate: null,
      setProgramStartDate: async () => {
        requestSignup("Setting your program week");
        return false;
      },

      checked: spotlight.checked,
      toggleExercise: blocked("Checking off exercises"),
      setExerciseChecked: blocked("Checking off exercises"),

      stats: history[history.length - 1] ?? emptyStats,
      setStats: blocked("Logging your check-in"),
      history,
      saveStats: blocked("Logging your check-in"),
      clearStats: blocked("Logging your check-in"),

      calendarEvents: [],
      addGame: blocked("Adding games"),
      removeGame: blocked("Removing games"),

      selectedFilter: "All",
      setSelectedFilter: () => {},
      selectedLevel: "All",
      setSelectedLevel: () => {},
      exerciseSearch: "",
      setExerciseSearch: () => {},
      expandedExercises: {},
      toggleExerciseCard: () => {},
      setExpandedExercises: () => {},

      workoutLogs: {},
      updateWorkoutLog: blocked("Logging workouts"),
      workoutNotes: {},
      updateWorkoutNote: blocked("Logging workouts"),

      prs: data.prs[spotlight.userId] ?? [],
      addPR: blocked("Tracking PRs"),
      deletePR: blocked("Tracking PRs"),

      substitutions: {},
      setSubstitution: blocked("Swapping exercises"),
      clearSubstitution: blocked("Swapping exercises"),
      teamOverride: null,
      startingProgram: null,
      setStartingProgram: async () => {
        requestSignup("Choosing a starting program");
        return false;
      },

      workoutStreak: spotlight.workoutStreak,
      workoutDates: (data.completedSessions[spotlight.userId] ?? []).map((session) => todayISO(new Date(session.ended_at))),

      syncError: null,
      syncRetry: null,
      reportSyncError: () => {},
      retrySyncError: () => {},
      clearSyncError: () => {},

      // Static sample data never fails to load.
      loadError: false,
      dataLoaded: true,
      reloadData: () => {}
    };
  }, [data, requestSignup]);

  return <TrackerContext.Provider value={value}>{children}</TrackerContext.Provider>;
}
