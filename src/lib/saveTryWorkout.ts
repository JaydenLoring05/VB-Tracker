import type { SupabaseClient } from "@supabase/supabase-js";

import type { HistoricalSet } from "@/lib/personalRecord";
import { startDateForWeek } from "@/lib/programSchedule";
import { todayISO } from "@/lib/storage";
import { tryWorkoutRecords, tryWorkoutRows, type TryWorkout } from "@/lib/tryWorkout";

/**
 * Writes a /try workout to the signed-in account, as that user, so RLS's "own
 * rows" policies apply. Throws if the workout or its sets didn't save.
 * `onSaved` runs as soon as they have; the checkmarks, records and program
 * start date after it are best effort, like in a normal workout.
 */
export async function saveTryWorkout(
  supabase: SupabaseClient,
  userId: string,
  workout: TryWorkout,
  onSaved: () => void
): Promise<void> {
  const rows = tryWorkoutRows(workout, userId);
  const again = { onConflict: "id", ignoreDuplicates: true };

  const { error: sessionError } = await supabase.from("workout_sessions").upsert(rows.session, again);
  if (sessionError) throw sessionError;
  const { error: setsError } = await supabase.from("workout_sets").upsert(rows.sets, again);
  if (setsError) throw setsError;
  onSaved();

  const { session, sets } = workout;
  const started = new Date(session.started_at);
  const exercises = [...new Set(sets.map((set) => set.exercise))];

  async function saveRecords() {
    const { data, error } = await supabase
      .from("workout_sets")
      .select("*")
      .eq("user_id", userId)
      .in("exercise", exercises)
      .neq("session_id", session.id);
    if (error) throw error;
    const records = tryWorkoutRecords(sets, (data ?? []) as HistoricalSet[]);
    if (records.length === 0) return;
    const date = started.toLocaleDateString("en-US");
    const { error: insertError } = await supabase
      .from("prs")
      .insert(records.map((record) => ({ user_id: userId, date, ...record })));
    if (insertError) throw insertError;
  }

  async function saveChecks() {
    if (!session.ended_at) return;
    const { error } = await supabase.from("exercise_checks").upsert(
      exercises.map((exercise) => ({ user_id: userId, week: session.week, day: session.day, exercise, checked: true })),
      { onConflict: "user_id,week,day,exercise" }
    );
    if (error) throw error;
  }

  // The first workout pins the athlete's program calendar, as in useStartWorkout.
  async function saveStartDate() {
    const { data, error } = await supabase
      .from("profiles")
      .select("program_start_date")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    if (data?.program_start_date) return;
    const { error: saveError } = await supabase
      .from("profiles")
      .upsert(
        { user_id: userId, program_start_date: startDateForWeek(session.week, todayISO(started)) },
        { onConflict: "user_id" }
      );
    if (saveError) throw saveError;
  }

  const results = await Promise.allSettled([saveRecords(), saveChecks(), saveStartDate()]);
  results.forEach((result) => {
    if (result.status === "rejected") console.error("Part of the first workout didn't save", result.reason);
  });
}
