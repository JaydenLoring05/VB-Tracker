import { describe, expect, it } from "vitest";

import {
  formatLastTime,
  lastSessionSetsByExercise,
  meetsTarget,
  parseTargetRange,
  todaysTarget
} from "@/lib/doubleProgression";
import { formatSetValue } from "@/lib/exerciseMeasure";

const reps = (weight: number | null, counts: number[]) => counts.map((count) => ({ weight, reps: count, seconds: null }));
const holds = (weight: number | null, seconds: number[]) => seconds.map((held) => ({ weight, reps: null, seconds: held }));
const lift = { takesWeight: true, timed: false };
const bodyweight = { takesWeight: false, timed: false };
const hold = { takesWeight: false, timed: true };

describe("parseTargetRange", () => {
  it("reads sets and a rep range, using the fewest sets", () => {
    expect(parseTargetRange("4-5x5")).toEqual({ sets: 4, low: 5, high: 5, unit: "reps" });
    expect(parseTargetRange("3x8-10")).toEqual({ sets: 3, low: 8, high: 10, unit: "reps" });
    expect(parseTargetRange("2-3x10-15 each side")).toEqual({ sets: 2, low: 10, high: 15, unit: "reps" });
    expect(parseTargetRange("5x5 @ 75%")).toEqual({ sets: 5, low: 5, high: 5, unit: "reps" });
  });

  it("reads holds in seconds", () => {
    expect(parseTargetRange("3x30-45 sec each side")).toEqual({ sets: 3, low: 30, high: 45, unit: "seconds" });
    expect(parseTargetRange("3x60 sec")).toEqual({ sets: 3, low: 60, high: 60, unit: "seconds" });
  });

  it("gives nothing when there is no sets-by-amount, or it is in minutes", () => {
    expect(parseTargetRange("10-20 min")).toBeNull();
    expect(parseTargetRange("3x10 min")).toBeNull();
    expect(parseTargetRange("As many as possible")).toBeNull();
  });
});

describe("todaysTarget, weighted lifts", () => {
  it("adds weight and restarts at the bottom of the range once every set hit the top", () => {
    const target = todaysTarget({ lastSets: reps(155, [10, 10, 10]), prescription: "3x8-10", ...lift });
    expect(target).toMatchObject({ kind: "add-weight", weight: 160, reps: 8 });
    expect(target?.reason).toBe("You got 10 on all 3 sets at 155. Go up 5.");
  });

  it("keeps the weight and asks for one more rep until every set is at the top", () => {
    const target = todaysTarget({ lastSets: reps(155, [10, 9, 8]), prescription: "3x8-10", ...lift });
    expect(target).toMatchObject({ kind: "add-reps", weight: 155, reps: 9 });
  });

  it("does not add weight on too few sets, even at the top of the range", () => {
    const target = todaysTarget({ lastSets: reps(155, [5]), prescription: "4-5x5", ...lift });
    expect(target).toMatchObject({ kind: "add-reps", weight: 155, reps: 5 });
    expect(target?.reason).toContain("all 4 sets");
  });

  it("judges the working sets, not lighter warm-up sets", () => {
    const lastSets = [...reps(95, [5]), ...reps(135, [5, 5, 5, 5])];
    expect(todaysTarget({ lastSets, prescription: "4x5", ...lift })).toMatchObject({ kind: "add-weight", weight: 140, reps: 5 });
  });

  it("never asks for fewer reps than the range, after a week of far fewer", () => {
    expect(todaysTarget({ lastSets: reps(100, [3, 3, 2]), prescription: "3x8-10", ...lift })).toMatchObject({
      weight: 100,
      reps: 8
    });
  });

  it("works across a phase change: last phase's 6s earn more weight on this phase's 5s", () => {
    expect(todaysTarget({ lastSets: reps(155, [6, 6, 6, 6]), prescription: "4-5x5", ...lift })).toMatchObject({
      kind: "add-weight",
      weight: 160,
      reps: 5
    });
  });

  it("matches last time on a lighter week instead of pushing", () => {
    const target = todaysTarget({ lastSets: reps(155, [5, 5, 5, 5]), prescription: "3x5", deload: true, ...lift });
    expect(target).toMatchObject({ kind: "match", weight: 155, reps: 5 });
  });
});

describe("todaysTarget, bodyweight and holds", () => {
  it("adds a rep at a time up to the top of the range", () => {
    expect(todaysTarget({ lastSets: reps(null, [8, 8, 7]), prescription: "3x8-10", ...bodyweight })).toMatchObject({
      kind: "add-reps",
      weight: null,
      reps: 8
    });
    expect(todaysTarget({ lastSets: reps(null, [9, 9, 9]), prescription: "3x8-10", ...bodyweight })).toMatchObject({ reps: 10 });
  });

  it("holds at the top of the range instead of piling on reps", () => {
    expect(todaysTarget({ lastSets: reps(null, [15, 15, 15]), prescription: "4-5x5", ...bodyweight })).toMatchObject({
      kind: "hold",
      reps: 15
    });
  });

  it("adds five seconds to a hold, capped at the top of the range", () => {
    expect(todaysTarget({ lastSets: holds(null, [35, 35, 30]), prescription: "3x30-45 sec", ...hold })).toMatchObject({
      kind: "add-seconds",
      seconds: 35
    });
    expect(todaysTarget({ lastSets: holds(null, [45, 45, 43]), prescription: "3x30-45 sec", ...hold })).toMatchObject({ seconds: 45 });
    expect(todaysTarget({ lastSets: holds(null, [45, 45, 45]), prescription: "3x30-45 sec", ...hold })).toMatchObject({
      kind: "hold",
      seconds: 45
    });
  });

  it("adds weight to a loaded carry once every hold is at the top", () => {
    expect(
      todaysTarget({ lastSets: holds(50, [40, 40, 40]), prescription: "3x30-40 sec", takesWeight: true, timed: true })
    ).toMatchObject({ kind: "add-weight", weight: 55, seconds: 30 });
  });
});

describe("todaysTarget says nothing when it has nothing honest to say", () => {
  it("no earlier sets", () => {
    expect(todaysTarget({ lastSets: [], prescription: "3x8-10", ...lift })).toBeNull();
  });

  it("a percent-of-max target, which already names the weight", () => {
    expect(todaysTarget({ lastSets: reps(155, [5, 5, 5, 5, 5]), prescription: "5x5 @ 75%", ...lift })).toBeNull();
  });

  it("jumps and sprints", () => {
    expect(todaysTarget({ lastSets: reps(null, [3, 3, 3]), prescription: "5x3", jump: true, ...bodyweight })).toBeNull();
  });

  it("a prescription with no range, or in the wrong measure", () => {
    expect(todaysTarget({ lastSets: holds(null, [600]), prescription: "10-20 min", ...hold })).toBeNull();
    expect(todaysTarget({ lastSets: reps(null, [10]), prescription: "3x30 sec", ...bodyweight })).toBeNull();
    expect(todaysTarget({ lastSets: [{ weight: 100, reps: null, seconds: null }], prescription: "3x5", ...lift })).toBeNull();
  });
});

describe("meetsTarget", () => {
  const target = todaysTarget({ lastSets: reps(155, [5, 5, 5, 5]), prescription: "4-5x5", ...lift })!;

  it("needs the weight and the reps", () => {
    expect(meetsTarget({ weight: 160, reps: 5 }, target)).toBe(true);
    expect(meetsTarget({ weight: 165, reps: 6 }, target)).toBe(true);
    expect(meetsTarget({ weight: 160, reps: 4 }, target)).toBe(false);
    expect(meetsTarget({ weight: 155, reps: 8 }, target)).toBe(false);
    expect(meetsTarget({ weight: null, reps: 5 }, target)).toBe(false);
  });

  it("checks seconds on a hold", () => {
    const holdTarget = todaysTarget({ lastSets: holds(null, [30, 30, 30]), prescription: "3x30-45 sec", ...hold })!;
    expect(meetsTarget({ weight: null, reps: null, seconds: 35 }, holdTarget)).toBe(true);
    expect(meetsTarget({ weight: null, reps: null, seconds: 34 }, holdTarget)).toBe(false);
  });
});

describe("lastSessionSetsByExercise", () => {
  const row = (exercise: string, session_id: string, set_number: number, weight: number, count: number) => ({
    exercise,
    session_id,
    set_number,
    weight,
    reps: count,
    seconds: null
  });

  it("keeps only each exercise's most recent workout, in set order", () => {
    // Newest first, as Workout Mode loads them.
    const rows = [
      row("Front Squat", "wed", 3, 95, 4),
      row("Front Squat", "wed", 2, 95, 5),
      row("Hip Thrust", "mon", 1, 135, 8),
      row("Front Squat", "wed", 1, 95, 5),
      row("Front Squat", "mon", 1, 90, 5)
    ];
    const last = lastSessionSetsByExercise(rows);
    expect(last["Front Squat"].map((set) => set.reps)).toEqual([5, 5, 4]);
    expect(last["Front Squat"].every((set) => set.session_id === "wed")).toBe(true);
    expect(last["Hip Thrust"]).toHaveLength(1);
  });
});

describe("formatLastTime", () => {
  it("writes one weight once", () => {
    expect(formatLastTime(reps(155, [5, 5, 4]), formatSetValue)).toBe("155 x 5, 5, 4");
  });

  it("writes each set in full when weights differ, or for holds and bodyweight", () => {
    expect(formatLastTime([...reps(95, [5]), ...reps(135, [5])], formatSetValue)).toBe("95 x 5, 135 x 5");
    expect(formatLastTime(holds(null, [35, 30]), formatSetValue)).toBe("35s, 30s");
    expect(formatLastTime(reps(null, [8, 7]), formatSetValue)).toBe("8 reps, 7 reps");
    expect(formatLastTime([], formatSetValue)).toBe("");
  });
});
