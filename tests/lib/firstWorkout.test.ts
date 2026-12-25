import { describe, expect, it } from "vitest";

import { POSITION_PROGRAMS } from "@/data/positionPrograms";
import { getWorkoutDays } from "@/data/workoutPlan";
import { FIRST_WORKOUT_LABEL, todayWorkoutCta } from "@/lib/dashboardCta";
import { firstWorkoutDay } from "@/lib/firstWorkout";
import { applyStartingProgram } from "@/lib/positionProgram";
import { resolveWorkoutDays } from "@/lib/programResolution";

const outside = resolveWorkoutDays(getWorkoutDays(1), 1, applyStartingProgram(null, "outside_opposite"), {});
const fresh = { days: outside, dataLoaded: true, finishedWorkouts: 0 };

describe("firstWorkoutDay", () => {
  it("offers the week's first workout to a new athlete who joins on a rest day", () => {
    // The real case: an outside hitter who joined on a Thursday.
    const day = firstWorkoutDay({ ...fresh, today: "Thursday" });
    expect(day?.day).toBe("Monday");
    expect(day?.exercises.length).toBeGreaterThan(0);
  });

  it("gives every starting program something to start on every day of the week", () => {
    for (const key of Object.keys(POSITION_PROGRAMS) as (keyof typeof POSITION_PROGRAMS)[]) {
      const days = resolveWorkoutDays(getWorkoutDays(1), 1, applyStartingProgram(null, key), {});
      for (const { day: today } of days) {
        const todayPlan = days.find((day) => day.day === today)!;
        const start = firstWorkoutDay({ ...fresh, days, today }) ?? todayPlan;
        expect(start.exercises.length, `${key} ${today}`).toBeGreaterThan(0);
        expect(start.rest, `${key} ${today}`).toBeFalsy();
      }
    }
  });

  it("leaves training days alone", () => {
    expect(firstWorkoutDay({ ...fresh, today: "Monday" })).toBeNull();
  });

  it("leaves rest days alone once they've finished a workout", () => {
    expect(firstWorkoutDay({ ...fresh, today: "Thursday", finishedWorkouts: 1 })).toBeNull();
  });

  it("waits for the account to load, and for the browser to know the day", () => {
    expect(firstWorkoutDay({ ...fresh, today: "Thursday", dataLoaded: false })).toBeNull();
    expect(firstWorkoutDay({ ...fresh, today: "" })).toBeNull();
  });

  it("keeps legs fresh around a game", () => {
    expect(firstWorkoutDay({ ...fresh, today: "Thursday", gameSoon: true })).toBeNull();
  });

  it("offers nothing when the program has no training days", () => {
    const empty = outside.map((day) => ({ ...day, rest: true, exercises: [] }));
    expect(firstWorkoutDay({ ...fresh, days: empty, today: "Thursday" })).toBeNull();
  });
});

describe("todayWorkoutCta with a first workout to offer", () => {
  const thursday = outside.find((day) => day.day === "Thursday");

  it("shows the big Start Workout 1 button on a rest day", () => {
    const cta = todayWorkoutCta(thursday, false, null, true);
    expect(cta.label).toBe(FIRST_WORKOUT_LABEL);
    expect(cta.prominent).toBe(true);
  });

  it("still puts a workout in progress first", () => {
    expect(todayWorkoutCta(thursday, true, "abc", true).href).toBe("/workout/abc");
  });
});
