import { describe, expect, it, vi } from "vitest";

import { saveTryWorkout } from "@/lib/saveTryWorkout";
import {
  newTryWorkout,
  parseTryWorkout,
  readyToSave,
  TRY_WORKOUT_KEPT_MS,
  tryPlan,
  tryWorkoutDay,
  tryWorkoutRecords,
  tryWorkoutRows,
  type TryAnswers,
  type TryWorkout
} from "@/lib/tryWorkout";
import type { WorkoutSet } from "@/types";

const answers: TryAnswers = { position: "Outside Hitter", ageGroup: "14to17", yearsLifting: "1to2", injuries: [] };
const NOW = new Date("2026-12-25T20:00:00Z");

const set = (id: string, exercise: string, weight: number | null, reps: number | null, seconds: number | null = null): WorkoutSet => ({
  id,
  session_id: "s1",
  exercise,
  set_number: 1,
  weight,
  reps,
  seconds,
  created_at: NOW.toISOString()
});

const workout = (change: Partial<TryWorkout> = {}): TryWorkout => ({
  ...newTryWorkout(answers, "Friday", "s1", NOW),
  sets: [set("a", "Front Squat", 95, 5), set("b", "Front Squat", 115, 5), set("c", "Side Planks", null, null, 30)],
  ...change
});

describe("tryWorkoutDay", () => {
  it("gives today's workout on a training day and the week's first one on a rest day", () => {
    expect(tryWorkoutDay(answers, "Friday")?.day).toBe("Friday");
    expect(tryWorkoutDay(answers, "Thursday")?.day).toBe("Monday");
    expect(tryWorkoutDay(answers, "Sunday")?.day).toBe("Monday");
  });

  it("has a workout for every position on every day", () => {
    for (const position of ["Outside Hitter", "Middle Blocker", "Opposite", "Setter", "Libero/DS"]) {
      for (const today of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]) {
        expect(tryWorkoutDay({ ...answers, position }, today)?.exercises.length, `${position} ${today}`).toBeGreaterThan(0);
      }
    }
  });

  it("changes the plan for a young beginner", () => {
    const young = tryPlan({ ...answers, ageGroup: "under14", yearsLifting: "none" });
    expect(young.map((day) => day.exercises)).not.toEqual(tryPlan(answers).map((day) => day.exercises));
  });
});

describe("parseTryWorkout", () => {
  it("reads back what was stored", () => {
    expect(parseTryWorkout(JSON.stringify(workout()), NOW.getTime())).toEqual(workout());
  });

  it("forgets a workout after a week", () => {
    const raw = JSON.stringify(workout());
    expect(parseTryWorkout(raw, NOW.getTime() + TRY_WORKOUT_KEPT_MS)).not.toBeNull();
    expect(parseTryWorkout(raw, NOW.getTime() + TRY_WORKOUT_KEPT_MS + 1)).toBeNull();
  });

  it("ignores anything malformed", () => {
    const bad = [
      null,
      "",
      "{",
      "null",
      "{}",
      JSON.stringify({ ...workout(), answers: { ...answers, position: "Goalkeeper" } }),
      JSON.stringify({ ...workout(), answers: { ...answers, ageGroup: "old" } }),
      JSON.stringify({ ...workout(), session: { ...workout().session, started_at: "yesterday" } }),
      JSON.stringify({ ...workout(), sets: [{ id: "a" }] })
    ];
    bad.forEach((raw) => expect(parseTryWorkout(raw, NOW.getTime()), String(raw)).toBeNull());
  });
});

describe("readyToSave", () => {
  it("needs a request, at least one set, and not to be saved already", () => {
    expect(readyToSave(workout({ saveRequested: true }))).toBe(true);
    expect(readyToSave(workout())).toBe(false);
    expect(readyToSave(workout({ saveRequested: true, saved: true }))).toBe(false);
    expect(readyToSave(workout({ saveRequested: true, sets: [] }))).toBe(false);
    expect(readyToSave(null)).toBe(false);
  });
});

describe("tryWorkoutRows", () => {
  it("puts every row on the account, with the browser's ids and the clock stopped", () => {
    const rows = tryWorkoutRows(workout(), "user-1");
    expect(rows.session).toMatchObject({ id: "s1", user_id: "user-1", week: 1, day: "Friday", ended_at: null, resumed_at: null });
    expect(rows.sets.map((row) => [row.id, row.session_id, row.user_id])).toEqual([
      ["a", "s1", "user-1"],
      ["b", "s1", "user-1"],
      ["c", "s1", "user-1"]
    ]);
  });
});

describe("tryWorkoutRecords", () => {
  it("records the best set of each exercise once", () => {
    expect(tryWorkoutRecords(workout().sets, []).map((record) => [record.exercise, record.value, record.unit])).toEqual([
      ["Front Squat", "115 x 5", "lbs"],
      ["Side Planks", "30", "sec"]
    ]);
  });

  it("skips what the account has already beaten, and rep-only sets", () => {
    const earlier = [{ exercise: "Front Squat", weight: 135 }];
    expect(tryWorkoutRecords([...workout().sets, set("d", "Box Jumps", null, 4)], earlier).map((r) => r.exercise)).toEqual([
      "Side Planks"
    ]);
  });
});

describe("saveTryWorkout", () => {
  function fakeSupabase(fail: string | null = null) {
    const writes: { table: string; rows: unknown; options?: unknown }[] = [];
    const from = (table: string) => {
      const write = async (rows: unknown, options?: unknown) => {
        if (table === fail) return { error: new Error(`${table} failed`) };
        writes.push({ table, rows, options });
        return { error: null };
      };
      const result = Promise.resolve({ data: table === "profiles" ? null : [], error: null });
      const query = Object.assign(result, {
        select: () => query,
        eq: () => query,
        in: () => query,
        neq: () => query,
        maybeSingle: () => result
      });
      return Object.assign(query, { upsert: write, insert: write });
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { client: { from } as any, writes };
  }

  it("saves the session before its sets, then the extras", async () => {
    const { client, writes } = fakeSupabase();
    const onSaved = vi.fn();
    const finished = workout();
    finished.session.ended_at = NOW.toISOString();
    await saveTryWorkout(client, "user-1", finished, onSaved);

    expect(writes.slice(0, 2).map((write) => write.table)).toEqual(["workout_sessions", "workout_sets"]);
    expect(writes[1].options).toEqual({ onConflict: "id", ignoreDuplicates: true });
    expect(writes.slice(2).map((write) => write.table).sort()).toEqual(["exercise_checks", "profiles", "prs"]);
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it("keeps the browser's copy when the sets don't save", async () => {
    const { client } = fakeSupabase("workout_sets");
    const onSaved = vi.fn();
    await expect(saveTryWorkout(client, "user-1", workout(), onSaved)).rejects.toThrow("workout_sets failed");
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("still counts as saved when only an extra fails", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = fakeSupabase("prs");
    const onSaved = vi.fn();
    await saveTryWorkout(client, "user-1", workout(), onSaved);
    expect(onSaved).toHaveBeenCalledOnce();
    quiet.mockRestore();
  });
});
