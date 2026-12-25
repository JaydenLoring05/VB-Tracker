"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { parseProgramDays, pickAssignedProgramId } from "@/lib/customProgram";
import { RECOMMENDED_PLAN_WEEKS } from "@/lib/missedWorkouts";
import { requestNotionSync } from "@/lib/notionSyncTrigger";
import { latestStatsUpsert } from "@/lib/statsRow";
import { programWeekOn } from "@/lib/programSchedule";
import { createClient } from "@/lib/supabase/client";
import type { StartingProgramKey } from "@/data/positionPrograms";
import { applyStartingProgram, parseStartingProgramKey } from "@/lib/positionProgram";
import { todayISO } from "@/lib/storage";
import { TeamOverrideData } from "@/lib/programResolution";
import { latestEntryPerDay, sameDayDateValues } from "@/lib/statsHistory";
import { fromStatsRow, type StatsRow } from "@/lib/statsRow";
import { CalendarEvent, StatEntry } from "@/types";

// Moved to src/lib/statsRow.ts so server code can use them; re-exported for existing imports.
export { fromStatsRow, type StatsRow };

export const emptyStats: StatEntry = {
  date: "",
  vertical: "",
  approach: "",
  weight: "",
  pullups: "",
  sleep: "",
  energy: "",
  stress: "",
  soreness: "",
  kneePain: "",
  shoulderPain: "",
  lowerBackPain: "",
  anklePain: "",
  motivation: ""
};

export type PRRecord = {
  id: string;
  date: string;
  exercise: string;
  value: string;
  unit: string;
  note: string;
};

export type WorkoutLogs = Record<string, string>;
export type WorkoutNotes = Record<string, string>;
export type ExerciseSubstitutions = Record<string, string>;

function numOrNull(value: number | "") {
  return value === "" ? null : value;
}

const BLANK_ENTRY: StatEntry = {
  date: "", vertical: "", approach: "", weight: "", pullups: "", sleep: "", energy: "", stress: "",
  soreness: "", kneePain: "", shoulderPain: "", lowerBackPain: "", anklePain: "", motivation: ""
};

function toStatsRow(entry: StatEntry): StatsRow {
  return {
    date: entry.date || null,
    vertical: numOrNull(entry.vertical),
    approach: numOrNull(entry.approach),
    weight: numOrNull(entry.weight),
    pullups: numOrNull(entry.pullups),
    sleep: numOrNull(entry.sleep),
    knee_pain: numOrNull(entry.kneePain),
    shoulder_pain: numOrNull(entry.shoulderPain),
    soreness: numOrNull(entry.soreness),
    energy: numOrNull(entry.energy),
    stress: numOrNull(entry.stress),
    lower_back_pain: numOrNull(entry.lowerBackPain),
    ankle_pain: numOrNull(entry.anklePain),
    motivation: numOrNull(entry.motivation)
  };
}

function computeStreak(workoutDates: Set<string>): number {
  const cursor = new Date();
  let streak = 0;

  if (!workoutDates.has(todayISO(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (workoutDates.has(todayISO(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

function makeDefaultEvents(): Omit<CalendarEvent, "id">[] {
  const start = new Date();
  const events: Omit<CalendarEvent, "id">[] = [];

  for (let i = 0; i < 28; i++) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    const iso = todayISO(date);
    const day = date.getDay();

    if ([1, 3, 5, 6].includes(day)) {
      events.push({ date: iso, type: "workout", title: "Workout" });
    }

    if ([2, 4].includes(day)) {
      events.push({ date: iso, type: "practice", title: "Volleyball Practice" });
    }

    if (day === 0) {
      events.push({ date: iso, type: "recovery", title: "Recovery" });
    }
  }

  return events;
}

export type TrackerContextValue = {
  userId: string;

  week: number;
  setWeek: (week: number) => void;
  /** Monday of program week 1 (profiles.program_start_date), or null if never set. */
  programStartDate: string | null;
  /** Saves a new program start date. Resolves false if it didn't save. */
  setProgramStartDate: (date: string) => Promise<boolean>;

  checked: Record<string, boolean>;
  toggleExercise: (day: string, exercise: string) => void;
  setExerciseChecked: (week: number, day: string, exercise: string, checked: boolean) => void;

  stats: StatEntry;
  setStats: React.Dispatch<React.SetStateAction<StatEntry>>;
  history: StatEntry[];
  saveStats: (options?: { testOnly?: boolean }) => void;
  clearStats: () => void;

  calendarEvents: CalendarEvent[];
  addGame: (title: string) => void;

  selectedFilter: string;
  setSelectedFilter: (filter: string) => void;
  selectedLevel: string;
  setSelectedLevel: (level: string) => void;
  exerciseSearch: string;
  setExerciseSearch: (search: string) => void;
  expandedExercises: Record<string, boolean>;
  toggleExerciseCard: (exerciseName: string) => void;
  setExpandedExercises: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;

  workoutLogs: WorkoutLogs;
  updateWorkoutLog: (day: string, exercise: string, value: string) => void;
  workoutNotes: WorkoutNotes;
  updateWorkoutNote: (day: string, note: string) => void;

  prs: PRRecord[];
  addPR: (pr: Omit<PRRecord, "id" | "date">) => void;
  deletePR: (id: string) => void;

  substitutions: ExerciseSubstitutions;
  setSubstitution: (originalExercise: string, chosenExercise: string) => void;
  clearSubstitution: (originalExercise: string) => void;
  /** The coach's plan changes, or the athlete's starting program when the coach hasn't made any. */
  teamOverride: TeamOverrideData | null;
  /** Position-based starting program the athlete picked (profiles.starting_program), or null for the recommended plan. */
  startingProgram: StartingProgramKey | null;
  /** Saves the starting program (null = recommended plan). Resolves false if it didn't save. */
  setStartingProgram: (key: StartingProgramKey | null) => Promise<boolean>;

  workoutStreak: number;
  /**
   * The local date (YYYY-MM-DD) of every finished workout, newest first, one
   * entry per workout (so a date repeats on a two-workout day). Feeds XP,
   * badges and streaks (G-01 to G-03).
   */
  workoutDates: string[];
  /** True once the plan and workout history have been read. False while (re)loading or if that failed. */
  dataLoaded: boolean;

  syncError: string | null;
  syncRetry: (() => void) | null;
  reportSyncError: (message: string, retry?: () => void) => void;
  retrySyncError: () => void;
  clearSyncError: () => void;

  /** True when the initial data load failed (data on screen may be empty, not real). */
  loadError: boolean;
  reloadData: () => void;
};

export const TrackerContext = createContext<TrackerContextValue | null>(null);

export function TrackerProvider({
  userId,
  children
}: {
  userId: string;
  children: React.ReactNode;
}) {
  const supabase = useMemo(() => createClient(), []);

  const [week, setWeek] = useState(1);
  const [programStartDate, setProgramStartDateState] = useState<string | null>(null);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [stats, setStats] = useState<StatEntry>(emptyStats);
  const [history, setHistory] = useState<StatEntry[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [selectedFilter, setSelectedFilter] = useState("All");
  const [selectedLevel, setSelectedLevel] = useState("All");
  const [exerciseSearch, setExerciseSearch] = useState("");
  const [expandedExercises, setExpandedExercises] = useState<Record<string, boolean>>({});

  const [workoutLogs, setWorkoutLogs] = useState<WorkoutLogs>({});
  const [workoutNotes, setWorkoutNotes] = useState<WorkoutNotes>({});
  const [prs, setPrs] = useState<PRRecord[]>([]);
  const [substitutions, setSubstitutions] = useState<ExerciseSubstitutions>({});
  const [teamOverride, setTeamOverride] = useState<TeamOverrideData | null>(null);
  const [startingProgram, setStartingProgramState] = useState<StartingProgramKey | null>(null);
  const [workoutStreak, setWorkoutStreak] = useState(0);
  const [workoutDates, setWorkoutDates] = useState<string[]>([]);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncRetry, setSyncRetry] = useState<(() => void) | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    // If the session dies while the app is open (revoked, refresh token
    // rejected, signed out in another tab), Supabase clears it and emits
    // SIGNED_OUT. Send the user to sign in instead of leaving a half-working app.
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") window.location.assign("/login");
    });

    return () => data.subscription.unsubscribe();
  }, [supabase]);

  // Stable identities: hooks list these in effect dependency arrays, and a new
  // function on every render made a failed load retry itself in a tight loop.
  const reportSyncError = useCallback((message: string, retry?: () => void) => {
    setSyncError(message);
    setSyncRetry(() => retry ?? null);
  }, []);

  const clearSyncError = useCallback(() => {
    setSyncError(null);
    setSyncRetry(null);
  }, []);

  const reloadData = useCallback(() => setLoadAttempt((attempt) => attempt + 1), []);

  useEffect(() => {
    // Before schema_v45 the column doesn't exist; the error just means no
    // starting program, so the athlete stays on the recommended plan.
    let cancelled = false;
    supabase
      .from("profiles")
      .select("starting_program")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!cancelled && !error) setStartingProgramState(parseStartingProgramKey(data?.starting_program));
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, userId]);

  const setStartingProgram = useCallback(
    async (key: StartingProgramKey | null) => {
      const { error } = await supabase
        .from("profiles")
        .upsert({ user_id: userId, starting_program: key }, { onConflict: "user_id" });
      if (error) {
        console.error("Failed to save starting program", error);
        return false;
      }
      setStartingProgramState(key);
      return true;
    },
    [supabase, userId]
  );

  const resolvedOverride = useMemo(
    () => applyStartingProgram(teamOverride, startingProgram),
    [teamOverride, startingProgram]
  );

  function retrySyncError() {
    if (syncRetry) {
      clearSyncError();
      syncRetry();
    }
  }

  useEffect(() => {
    // Fire-and-forget: lets a coach see "last opened the app" for their
    // roster. Not critical, so failures are logged but never surfaced to
    // the user via reportSyncError.
    supabase
      .from("profiles")
      .upsert({ user_id: userId, last_active_at: new Date().toISOString() }, { onConflict: "user_id" })
      .then(({ error }) => {
        if (error) console.error("Failed to update last-active timestamp", error);
      });
  }, [supabase, userId]);

  useEffect(() => {
    // Open on the athlete's current program week instead of week 1. Before
    // schema_v44 the column doesn't exist; the error just leaves week 1.
    let cancelled = false;
    supabase
      .from("profiles")
      .select("program_start_date")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled || error || !data?.program_start_date) return;
        const startDate = data.program_start_date as string;
        setProgramStartDateState(startDate);
        const current = programWeekOn(startDate, todayISO());
        if (current != null) setWeek(Math.min(Math.max(current, 1), RECOMMENDED_PLAN_WEEKS));
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, userId]);

  const setProgramStartDate = useCallback(
    async (date: string) => {
      const { error } = await supabase
        .from("profiles")
        .upsert({ user_id: userId, program_start_date: date }, { onConflict: "user_id" });
      if (error) {
        console.error("Failed to save program start date", error);
        return false;
      }
      setProgramStartDateState(date);
      return true;
    },
    [supabase, userId]
  );

  useEffect(() => {
    function handleOnline() {
      if (syncRetry) retrySyncError();
    }

    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncRetry]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoadError(false);
      setDataLoaded(false);

      try {
        await loadAll();
      } catch (error) {
        console.error("Failed to load tracker data", error);
        if (!cancelled) setLoadError(true);
      }
    }

    async function loadAll() {
      const [
        checksRes,
        logsRes,
        notesRes,
        latestRes,
        historyRes,
        calendarRes,
        prsRes,
        sessionsRes,
        substitutionsRes,
        teamMemberRes
      ] = await Promise.all([
        supabase.from("exercise_checks").select("week, day, exercise, checked").eq("user_id", userId),
        supabase.from("workout_logs").select("week, day, exercise, value").eq("user_id", userId),
        supabase.from("workout_notes").select("week, day, note").eq("user_id", userId),
        supabase.from("latest_stats").select("*").eq("user_id", userId).maybeSingle(),
        supabase
          .from("stats_history")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: true }),
        supabase
          .from("calendar_events")
          .select("id, date, type, title, notes")
          .eq("user_id", userId),
        supabase
          .from("prs")
          .select("id, date, exercise, value, unit, note")
          .eq("user_id", userId)
          .order("created_at", { ascending: false }),
        supabase
          .from("workout_sessions")
          .select("ended_at")
          .eq("user_id", userId)
          .not("ended_at", "is", null)
          .order("ended_at", { ascending: false })
          // Every finished workout, for XP and badges. One short column, so
          // even years of training stay a small read.
          .limit(2000),
        supabase
          .from("exercise_substitutions")
          .select("original_exercise, chosen_exercise")
          .eq("user_id", userId),
        supabase.from("team_members").select("team_id").eq("user_id", userId).maybeSingle()
      ]);

      if (cancelled) return;

      // A failed read comes back as { error, data: null }, which the code
      // below would render as "no data yet". Flag it so the app can say the
      // load failed (and offer a retry) instead of showing an empty account.
      const failed = [
        checksRes,
        logsRes,
        notesRes,
        latestRes,
        historyRes,
        calendarRes,
        prsRes,
        sessionsRes,
        substitutionsRes,
        teamMemberRes
      ].find((res) => res.error);

      if (failed) {
        console.error("Failed to load tracker data", failed.error);
        setLoadError(true);
        // Don't seed defaults or overwrite state from a partial read.
        return;
      }

      const checksMap: Record<string, boolean> = {};
      (checksRes.data ?? []).forEach((row) => {
        checksMap[`${row.week}-${row.day}-${row.exercise}`] = row.checked;
      });
      setChecked(checksMap);

      const logsMap: WorkoutLogs = {};
      (logsRes.data ?? []).forEach((row) => {
        logsMap[`${row.week}-${row.day}-${row.exercise}-log`] = row.value;
      });
      setWorkoutLogs(logsMap);

      const notesMap: WorkoutNotes = {};
      (notesRes.data ?? []).forEach((row) => {
        notesMap[`${row.week}-${row.day}-notes`] = row.note;
      });
      setWorkoutNotes(notesMap);

      setStats(latestRes.data ? fromStatsRow(latestRes.data) : emptyStats);
      // One entry per day (the latest save), with dates normalized; see src/lib/statsHistory.ts.
      setHistory(latestEntryPerDay((historyRes.data ?? []) as StatsRow[]).map(fromStatsRow));

      if ((calendarRes.data ?? []).length > 0) {
        setCalendarEvents(calendarRes.data as CalendarEvent[]);
      } else {
        const defaults = makeDefaultEvents().map((event) => ({ ...event, user_id: userId }));
        const inserted = await supabase
          .from("calendar_events")
          .upsert(defaults, { onConflict: "user_id,date,type,title", ignoreDuplicates: true })
          .select();
        if (cancelled) return;
        if (inserted.error) {
          reportSyncError("Couldn't set up your training calendar. Pull to refresh to try again.");
        } else if (inserted.data) {
          setCalendarEvents(inserted.data as CalendarEvent[]);
        }
      }

      setPrs((prsRes.data ?? []) as PRRecord[]);

      const substitutionsMap: ExerciseSubstitutions = {};
      (substitutionsRes.data ?? []).forEach((row) => {
        substitutionsMap[row.original_exercise] = row.chosen_exercise;
      });
      setSubstitutions(substitutionsMap);

      const teamId = teamMemberRes.data?.team_id ?? null;
      if (teamId) {
        const [teamRes, defaultsRes, overridesRes, assignmentsRes, groupsRes] = await Promise.all([
          supabase.from("teams").select("plan_tier").eq("id", teamId).maybeSingle(),
          supabase
            .from("team_exercise_defaults")
            .select("original_exercise, chosen_exercise")
            .eq("team_id", teamId),
          supabase.from("team_day_overrides").select("phase, day, exercises").eq("team_id", teamId),
          supabase
            .from("team_program_assignments")
            .select("program_id, scope, group_id, user_id, updated_at")
            .eq("team_id", teamId),
          supabase.from("team_group_members").select("group_id").eq("user_id", userId)
        ]);

        // Coach-built program (schema_v43). Any error here (including the
        // tables not existing yet) just means the athlete stays on the
        // recommended plan.
        let customProgram: TeamOverrideData["customProgram"] = null;
        if (!assignmentsRes.error && !groupsRes.error) {
          const programId = pickAssignedProgramId(
            (assignmentsRes.data ?? []).map((row) => ({
              programId: row.program_id,
              scope: row.scope,
              groupId: row.group_id,
              userId: row.user_id,
              updatedAt: row.updated_at
            })),
            userId,
            (groupsRes.data ?? []).map((row) => row.group_id)
          );
          if (programId) {
            const programRes = await supabase
              .from("team_programs")
              .select("id, name, days")
              .eq("id", programId)
              .maybeSingle();
            if (!programRes.error && programRes.data) {
              customProgram = {
                id: programRes.data.id,
                name: programRes.data.name,
                days: parseProgramDays(programRes.data.days)
              };
            }
          }
        }

        if (!cancelled) {
          const exerciseDefaults: Record<string, string> = {};
          (defaultsRes.data ?? []).forEach((row) => {
            exerciseDefaults[row.original_exercise] = row.chosen_exercise;
          });

          const dayOverrides: Record<string, string[]> = {};
          (overridesRes.data ?? []).forEach((row) => {
            dayOverrides[`${row.phase}-${row.day}`] = row.exercises;
          });

          setTeamOverride({
            planTier: (teamRes.data?.plan_tier as "pilot" | "paid") ?? "pilot",
            exerciseDefaults,
            dayOverrides,
            customProgram
          });
        }
      } else if (!cancelled) {
        setTeamOverride(null);
      }

      const finishedDates = (sessionsRes.data ?? [])
        .filter((row): row is { ended_at: string } => row.ended_at != null)
        .map((row) => todayISO(new Date(row.ended_at)));
      setWorkoutDates(finishedDates);
      setWorkoutStreak(computeStreak(new Set(finishedDates)));
      if (!cancelled) setDataLoaded(true);
    }

    load();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, userId, loadAttempt]);

  function toggleExercise(day: string, exercise: string) {
    const key = `${week}-${day}-${exercise}`;
    setExerciseChecked(week, day, exercise, !checked[key]);
  }

  function setExerciseChecked(
    checkedWeek: number,
    day: string,
    exercise: string,
    isChecked: boolean
  ) {
    const key = `${checkedWeek}-${day}-${exercise}`;
    const previous = checked[key];

    setChecked((current) => ({ ...current, [key]: isChecked }));

    supabase
      .from("exercise_checks")
      .upsert(
        { user_id: userId, week: checkedWeek, day, exercise, checked: isChecked },
        { onConflict: "user_id,week,day,exercise" }
      )
      .then(({ error }) => {
        if (error) {
          console.error("Failed to save exercise check", error);
          setChecked((current) => ({ ...current, [key]: previous }));
          reportSyncError(
            "Couldn't save that checkmark. Check your connection and try again.",
            () => setExerciseChecked(checkedWeek, day, exercise, isChecked)
          );
        }
      });
  }

  function updateWorkoutLog(day: string, exercise: string, value: string) {
    const key = `${week}-${day}-${exercise}-log`;
    const previous = workoutLogs[key];

    setWorkoutLogs((current) => ({ ...current, [key]: value }));

    supabase
      .from("workout_logs")
      .upsert(
        { user_id: userId, week, day, exercise, value },
        { onConflict: "user_id,week,day,exercise" }
      )
      .then(({ error }) => {
        if (error) {
          console.error("Failed to save workout log", error);
          setWorkoutLogs((current) => ({ ...current, [key]: previous }));
          reportSyncError(
            "Couldn't save that entry. Check your connection and try again.",
            () => updateWorkoutLog(day, exercise, value)
          );
        }
      });
  }

  function updateWorkoutNote(day: string, note: string) {
    const key = `${week}-${day}-notes`;
    const previous = workoutNotes[key];

    setWorkoutNotes((current) => ({ ...current, [key]: note }));

    supabase
      .from("workout_notes")
      .upsert(
        { user_id: userId, week, day, note },
        { onConflict: "user_id,week,day" }
      )
      .then(({ error }) => {
        if (error) {
          console.error("Failed to save workout note", error);
          setWorkoutNotes((current) => ({ ...current, [key]: previous }));
          reportSyncError(
            "Couldn't save that note. Check your connection and try again.",
            () => updateWorkoutNote(day, note)
          );
        }
      });
  }

  function saveStats(options?: { testOnly?: boolean }) {
    const testOnly = options?.testOnly === true;
    const previousStats = stats;
    const previousHistory = history;
    const [today, legacyToday] = sameDayDateValues();
    // Test-day numbers (B-09): keep today's real check-in as it is (or leave
    // the wellness fields blank if there isn't one) and change only the
    // numbers that were edited, so a saved vertical is never a fake check-in.
    const todayEntry = history.find((item) => item.date === today);
    const entry: StatEntry = testOnly
      ? {
          ...(todayEntry ?? BLANK_ENTRY),
          date: today,
          vertical: stats.vertical,
          approach: stats.approach,
          weight: stats.weight,
          pullups: stats.pullups
        }
      : { ...stats, date: today };

    if (!testOnly) setStats(entry);
    // A second save on the same day replaces that day's entry instead of adding one.
    setHistory((current) => [...current.filter((item) => item.date !== today), entry]);

    const row = toStatsRow(entry);
    const testColumns = {
      vertical: row.vertical,
      approach: row.approach,
      weight: row.weight,
      pullups: row.pullups
    };
    let failed = false;

    function rollbackOnce(message: string) {
      if (failed) return;
      failed = true;
      setStats(previousStats);
      setHistory(previousHistory);
      reportSyncError(message, () => saveStats(options));
    }

    supabase
      .from("latest_stats")
      .upsert(
        testOnly
          ? ({ user_id: userId, ...testColumns } as unknown as StatsRow) // no updated_at: "last check-in" must not move
          : latestStatsUpsert(userId, row),
        { onConflict: "user_id" }
      )
      .then(({ error }) => {
        if (error) {
          console.error("Failed to save latest stats", error);
          rollbackOnce("Couldn't save your stats. Check your connection and try again.");
        }
      });

    // Update today's row if there is one (saved in either date format), else insert.
    supabase
      .from("stats_history")
      .select("id")
      .eq("user_id", userId)
      .in("date", [today, legacyToday])
      .order("created_at", { ascending: false })
      .limit(1)
      .then(async ({ data: existing, error: lookupError }) => {
        if (lookupError) {
          console.error("Failed to look up today's stats entry", lookupError);
          rollbackOnce("Couldn't save your stats. Check your connection and try again.");
          return;
        }
        const todayRow = existing?.[0] as { id: string } | undefined;
        const { error } = todayRow
          ? await supabase
              .from("stats_history")
              .update(testOnly ? testColumns : row)
              .eq("id", todayRow.id).eq("user_id", userId)
          : await supabase.from("stats_history").insert({ user_id: userId, ...row });
        if (error) {
          console.error("Failed to save stats history", error);
          rollbackOnce("Couldn't save your stats. Check your connection and try again.");
          return;
        }
        requestNotionSync();
      });
  }

  function clearStats() {
    const previousHistory = history;
    setHistory([]);

    supabase
      .from("stats_history")
      .delete()
      .eq("user_id", userId)
      .then(({ error }) => {
        if (error) {
          console.error("Failed to clear stats history", error);
          setHistory(previousHistory);
          reportSyncError("Couldn't clear your stats history. Try again.", () => clearStats());
        }
      });
  }

  function addGame(title: string) {
    const date = todayISO();

    supabase
      .from("calendar_events")
      .insert({ user_id: userId, date, type: "game", title })
      .select()
      .single()
      .then(({ data, error }) => {
        if (error) {
          console.error("Failed to add game", error);
          reportSyncError("Couldn't add that game to your calendar. Try again.", () => addGame(title));
          return;
        }
        setCalendarEvents((events) => [...events, data as CalendarEvent]);
      });
  }

  function toggleExerciseCard(exerciseName: string) {
    setExpandedExercises((current) => ({
      ...current,
      [exerciseName]: !current[exerciseName]
    }));
  }

  function addPR(pr: Omit<PRRecord, "id" | "date">) {
    const date = new Date().toLocaleDateString("en-US");

    supabase
      .from("prs")
      .insert({ user_id: userId, date, ...pr })
      .select()
      .single()
      .then(({ data, error }) => {
        if (error) {
          console.error("Failed to add PR", error);
          reportSyncError("Couldn't save that PR. Try again.", () => addPR(pr));
          return;
        }
        setPrs((current) => [data as PRRecord, ...current]);
      });
  }

  function setSubstitution(originalExercise: string, chosenExercise: string) {
    const previous = substitutions[originalExercise];

    setSubstitutions((current) => ({ ...current, [originalExercise]: chosenExercise }));

    supabase
      .from("exercise_substitutions")
      .upsert(
        { user_id: userId, original_exercise: originalExercise, chosen_exercise: chosenExercise },
        { onConflict: "user_id,original_exercise" }
      )
      .then(({ error }) => {
        if (error) {
          console.error("Failed to save exercise substitution", error);
          setSubstitutions((current) => {
            const next = { ...current };
            if (previous === undefined) {
              delete next[originalExercise];
            } else {
              next[originalExercise] = previous;
            }
            return next;
          });
          reportSyncError(
            "Couldn't save that swap. Check your connection and try again.",
            () => setSubstitution(originalExercise, chosenExercise)
          );
        }
      });
  }

  function clearSubstitution(originalExercise: string) {
    const previous = substitutions[originalExercise];
    if (previous === undefined) return;

    setSubstitutions((current) => {
      const next = { ...current };
      delete next[originalExercise];
      return next;
    });

    supabase
      .from("exercise_substitutions")
      .delete()
      .eq("user_id", userId)
      .eq("original_exercise", originalExercise)
      .then(({ error }) => {
        if (error) {
          console.error("Failed to clear exercise substitution", error);
          setSubstitutions((current) => ({ ...current, [originalExercise]: previous }));
          reportSyncError("Couldn't reset that exercise. Try again.", () =>
            clearSubstitution(originalExercise)
          );
        }
      });
  }

  function deletePR(id: string) {
    const previous = prs;
    setPrs((current) => current.filter((pr) => pr.id !== id));

    supabase
      .from("prs")
      .delete()
      .eq("id", id)
      .eq("user_id", userId)
      .then(({ error }) => {
        if (error) {
          console.error("Failed to delete PR", error);
          setPrs(previous);
          reportSyncError("Couldn't delete that PR. Try again.", () => deletePR(id));
        }
      });
  }

  const value: TrackerContextValue = {
    userId,
    week,
    setWeek,
    programStartDate,
    setProgramStartDate,
    checked,
    toggleExercise,
    setExerciseChecked,
    stats,
    setStats,
    history,
    saveStats,
    clearStats,
    calendarEvents,
    addGame,
    selectedFilter,
    setSelectedFilter,
    selectedLevel,
    setSelectedLevel,
    exerciseSearch,
    setExerciseSearch,
    expandedExercises,
    toggleExerciseCard,
    setExpandedExercises,
    workoutLogs,
    updateWorkoutLog,
    workoutNotes,
    updateWorkoutNote,
    prs,
    addPR,
    deletePR,
    substitutions,
    setSubstitution,
    clearSubstitution,
    teamOverride: resolvedOverride,
    startingProgram,
    setStartingProgram,
    workoutStreak,
    workoutDates,
    dataLoaded,
    syncError,
    syncRetry,
    reportSyncError,
    retrySyncError,
    clearSyncError,
    loadError,
    reloadData
  };

  return <TrackerContext.Provider value={value}>{children}</TrackerContext.Provider>;
}

export function useTrackerContext() {
  const context = useContext(TrackerContext);

  if (!context) {
    throw new Error("useTrackerContext must be used within a TrackerProvider");
  }

  return context;
}
