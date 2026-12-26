import { describe, expect, it } from "vitest";

import {
  daysSinceSets,
  formatLastTime,
  hasNumbers,
  lastSessionSetsByExercise,
  meetsTarget,
  parseTargetRange,
  todaysTarget,
  setNumbersProblem,
  workingWeight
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

describe("todaysTarget holds or goes down when unsure", () => {
  const NOW = new Date("2026-12-25T18:00:00Z");
  const on = (date: string, sets: ReturnType<typeof reps>) => sets.map((set) => ({ ...set, created_at: `${date}T18:00:00Z` }));

  it("ignores one heavy single: the working weight is the one with the sets", () => {
    const lastSets = [...reps(135, [5, 5, 5]), ...reps(185, [1])];
    const target = todaysTarget({ lastSets, prescription: "3x5", ...lift });
    expect(target).toMatchObject({ kind: "add-weight", weight: 140, reps: 5 });
    expect(todaysTarget({ lastSets, prescription: "4-5x5", ...lift })).toMatchObject({ weight: 135, reps: 5 });
    expect(todaysTarget({ lastSets, prescription: "3x5", deload: true, ...lift })).toMatchObject({ kind: "match", weight: 135, reps: 5 });
  });

  it("ignores a typo ten times the weight", () => {
    const lastSets = [...reps(135, [5, 5, 5]), ...reps(1350, [5])];
    expect(todaysTarget({ lastSets, prescription: "4x5", ...lift })?.weight).toBe(135);
  });

  it("takes the top of a ramp, but not a leap", () => {
    expect(workingWeight([...reps(95, [5]), ...reps(135, [5]), ...reps(155, [5]), ...reps(175, [5])], 4)).toBe(175);
    expect(workingWeight([...reps(135, [5]), ...reps(1350, [5])], 3)).toBe(135);
    expect(workingWeight([...reps(95, [5]), ...reps(135, [5]), ...reps(275, [1])], 3)).toBe(135);
    expect(workingWeight([...reps(135, [5, 5]), ...reps(155, [5, 5])], 3)).toBe(155);
    // A ramp that ends in a heavy single: the working weight is where the reps were.
    const peak = [...reps(95, [5]), ...reps(135, [5]), ...reps(155, [3]), ...reps(175, [1])];
    expect(workingWeight(peak, 4, 4)).toBe(135);
    expect(todaysTarget({ lastSets: peak, prescription: "4x5", deload: true, ...lift })).toMatchObject({ weight: 135 });
    const old = new Date(Date.now() - 20 * 86400000).toISOString();
    expect(
      todaysTarget({ lastSets: peak.map((set) => ({ ...set, created_at: old })), prescription: "4x5", now: new Date(), ...lift })
    ).toMatchObject({ kind: "match", weight: 135 });
    const light = [...reps(50, [5]), ...reps(60, [5]), ...reps(70, [3]), ...reps(80, [1])];
    expect(todaysTarget({ lastSets: light, prescription: "4x5", deload: true, ...lift })).toMatchObject({ weight: 60 });
    expect(workingWeight([...reps(135, [2]), ...reps(155, [1])], 3, 4)).toBe(135);
    // A ramp's top set never earns more weight by itself.
    const ramp = [...reps(95, [5]), ...reps(135, [5]), ...reps(155, [5]), ...reps(175, [5])];
    expect(todaysTarget({ lastSets: ramp, prescription: "4x5", ...lift })).toMatchObject({ kind: "add-reps", weight: 175, reps: 5 });
    expect(workingWeight([...reps(135, [5, 5, 5]), ...reps(155, [5, 5, 5])], 3)).toBe(155);
    expect(workingWeight(reps(null, [8]), 3)).toBeNull();
  });

  it("takes weight off when today asks for clearly more reps than last time", () => {
    // 100 x 3,3,2 against 3x8-10: 100 for 8 would be a guess.
    const missed = todaysTarget({ lastSets: reps(100, [3, 3, 2]), prescription: "3x8-10", ...lift });
    expect(missed).toMatchObject({ kind: "lighter", reps: 8 });
    expect(missed!.weight!).toBeLessThan(100);
    expect(missed!.weight! % 5).toBe(0);
    // A new phase: fives last time, eights today.
    const phase = todaysTarget({ lastSets: reps(60, [5, 5, 5, 5]), prescription: "2-3x8", ...lift });
    expect(phase).toMatchObject({ kind: "lighter", reps: 8 });
    expect(phase!.weight!).toBeLessThan(60);
  });

  it("matches last time in the taper instead of asking for more reps", () => {
    const target = todaysTarget({ lastSets: reps(60, [5, 5, 5, 5]), prescription: "2-3x8", deload: true, ...lift });
    expect(target).toMatchObject({ kind: "match", weight: 60, reps: 5 });
  });

  it("names no weight when a lighter one can't be worked out", () => {
    const target = todaysTarget({ lastSets: reps(2.5, [2, 2, 2]), prescription: "3x8-10", ...lift });
    expect(target).toMatchObject({ kind: "restart", weight: null, reps: null });
    expect(hasNumbers(target!)).toBe(false);
    expect(meetsTarget({ weight: 500, reps: 50 }, target!)).toBe(false);
  });

  it("adds reps, not weight, when a plate is more than a tenth of the weight", () => {
    // 5 lb shoulder raises must never become 10.
    expect(todaysTarget({ lastSets: reps(5, [8, 8, 8]), prescription: "3x8", ...lift })).toMatchObject({
      kind: "add-reps",
      weight: 5,
      reps: 9
    });
    expect(todaysTarget({ lastSets: reps(2.5, [8, 8, 8]), prescription: "3x8", ...lift })).toMatchObject({ weight: 2.5, reps: 9 });
    expect(todaysTarget({ lastSets: reps(20, [11, 11, 11]), prescription: "3x8", ...lift })).toMatchObject({
      kind: "hold",
      weight: 20,
      reps: 11
    });
  });

  it("steps 2.5 under 50 once that is a tenth or less, and 5 from 50 up", () => {
    expect(todaysTarget({ lastSets: reps(30, [8, 8, 8]), prescription: "3x8", ...lift })).toMatchObject({ kind: "add-weight", weight: 32.5 });
    expect(todaysTarget({ lastSets: reps(45, [8, 8, 8]), prescription: "3x8", ...lift })).toMatchObject({ weight: 47.5 });
    expect(todaysTarget({ lastSets: reps(50, [8, 8, 8]), prescription: "3x8", ...lift })).toMatchObject({ weight: 55 });
  });

  it("only promises more weight where more weight comes next", () => {
    const prehab = todaysTarget({ lastSets: reps(60, [10, 9, 8]), prescription: "3x8-10", holdWeight: true, ...lift });
    expect(prehab?.reason).not.toContain("goes up");
    const light = todaysTarget({ lastSets: reps(5, [10, 9, 8]), prescription: "3x8-10", ...lift });
    expect(light?.reason).not.toContain("goes up");
    const heavy = todaysTarget({ lastSets: reps(155, [10, 9, 8]), prescription: "3x8-10", ...lift });
    expect(heavy?.reason).toContain("the weight goes up next time");
  });

  it("never adds weight to shoulder prehab lifts", () => {
    const target = todaysTarget({ lastSets: reps(60, [10, 10, 10]), prescription: "3x8-10", holdWeight: true, ...lift });
    expect(target).toMatchObject({ kind: "add-reps", weight: 60, reps: 11 });
  });

  it("matches last time after more than two weeks away", () => {
    const target = todaysTarget({ lastSets: on("2026-12-05", reps(225, [5, 5, 5])), prescription: "3x5", now: NOW, ...lift });
    expect(target).toMatchObject({ kind: "match", weight: 225, reps: 5 });
    expect(target?.reason).toContain("20 days");
  });

  it("gives no numbers after more than six weeks away", () => {
    const target = todaysTarget({ lastSets: on("2026-04-25", reps(225, [5, 5, 5])), prescription: "3x5", now: NOW, ...lift });
    expect(target).toMatchObject({ kind: "restart", weight: null, reps: null, seconds: null });
    expect(target?.reason).toContain("Start lighter");
  });

  it("pushes as usual within two weeks", () => {
    const target = todaysTarget({ lastSets: on("2026-12-18", reps(225, [5, 5, 5])), prescription: "3x5", now: NOW, ...lift });
    expect(target).toMatchObject({ kind: "add-weight", weight: 230 });
    expect(daysSinceSets(on("2026-12-18", reps(225, [5])), NOW)).toBe(7);
    expect(daysSinceSets(reps(225, [5]), NOW)).toBeNull();
  });

  it("goes one step at a time on bodyweight reps and holds, even far below the range", () => {
    expect(todaysTarget({ lastSets: reps(null, [3, 3, 2]), prescription: "3x8-10", ...bodyweight })).toMatchObject({ reps: 3 });
    expect(todaysTarget({ lastSets: holds(null, [10, 10, 10]), prescription: "3x30-45 sec", ...hold })).toMatchObject({ seconds: 15 });
  });

  it("holds a light loaded carry at the top instead of adding a big jump", () => {
    expect(
      todaysTarget({ lastSets: holds(20, [40, 40, 40]), prescription: "3x30-40 sec", takesWeight: true, timed: true })
    ).toMatchObject({ kind: "hold", weight: 20, seconds: 40 });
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

  it("counts a set saved twice once, so a duplicate never earns more weight", () => {
    const row = (set_number: number, id: string) => ({
      id, session_id: "s1", exercise: "Squat", set_number, weight: 190, reps: 5, seconds: null, created_at: "2026-12-20T18:00:00Z"
    });
    const rows = [row(3, "d"), row(3, "c"), row(2, "b"), row(1, "a")];
    const last = lastSessionSetsByExercise(rows).Squat;
    expect(last).toHaveLength(3);
    expect(todaysTarget({ lastSets: last, prescription: "4x5", takesWeight: true, timed: false })).toMatchObject({ weight: 190 });
  });

  it("refuses numbers nobody lifts", () => {
    const ok = { weight: 135, reps: 5, seconds: null };
    expect(setNumbersProblem(ok)).toBeNull();
    expect(setNumbersProblem({ weight: null, reps: 12, seconds: null })).toBeNull();
    expect(setNumbersProblem({ weight: null, reps: null, seconds: 45 })).toBeNull();
    for (const weight of [-135, 0, 10000, 99999999, Number.NaN]) expect(setNumbersProblem({ ...ok, weight })).toContain("Weight");
    for (const reps of [0, -3, 999, 2.5]) expect(setNumbersProblem({ ...ok, reps })).toContain("Reps");
    for (const seconds of [0, -5, 99999]) expect(setNumbersProblem({ weight: null, reps: null, seconds })).toContain("Seconds");
  });
});
