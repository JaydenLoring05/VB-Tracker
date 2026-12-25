import { describe, expect, it } from "vitest";

import { getWorkoutDays } from "@/data/workoutPlan";
import {
  adaptWorkoutDays,
  DEFAULT_TRAINING_PROFILE,
  isDefaultProfile,
  parseTrainingProfile,
  profileFromRow,
  profileToRow,
  seasonTarget,
  TrainingProfile
} from "@/lib/trainingProfile";

const WEEK = 6; // Build phase: lifts are "3-4x8", jumps "4x3".
const profile = (extra: Partial<TrainingProfile>): TrainingProfile => ({ ...DEFAULT_TRAINING_PROFILE, ...extra });
const monday = (p: TrainingProfile) => adaptWorkoutDays(getWorkoutDays(WEEK), WEEK, p).find((day) => day.day === "Monday")!;
const tuesday = (p: TrainingProfile) => adaptWorkoutDays(getWorkoutDays(WEEK), WEEK, p).find((day) => day.day === "Tuesday")!;

describe("seasonTarget (P-04a)", () => {
  it("leaves the plan as written off-season or when the season isn't known", () => {
    expect(seasonTarget("3-4x8", "Hip Thrust", "offSeason")).toBe("3-4x8");
    expect(seasonTarget("3-4x8", "Hip Thrust", null)).toBe("3-4x8");
    expect(seasonTarget("4x3", "Box Jumps", undefined)).toBe("4x3");
  });

  it("takes the low end of a lift's sets in preseason and leaves jumps alone", () => {
    expect(seasonTarget("3-4x8", "Hip Thrust", "preseason")).toBe("3x8");
    expect(seasonTarget("4x6", "Hip Thrust", "preseason")).toBe("4x6");
    expect(seasonTarget("4x3", "Box Jumps", "preseason")).toBe("4x3");
  });

  it("drops a set on lifts and jumps in season, never below 2", () => {
    expect(seasonTarget("3-4x8", "Hip Thrust", "inSeason")).toBe("3x8");
    expect(seasonTarget("4x6", "Hip Thrust", "inSeason")).toBe("3x6");
    expect(seasonTarget("5x3", "Box Jumps", "inSeason")).toBe("4x3");
    expect(seasonTarget("2x8", "Hip Thrust", "inSeason")).toBe("2x8");
  });

  it("never changes rehab, core or mobility", () => {
    expect(seasonTarget("3x30-45 sec", "Planks", "inSeason")).toBe("3x30-45 sec");
    expect(seasonTarget("2-3x10-15 each side", "Lateral Band Walks", "inSeason")).toBe("2-3x10-15 each side");
    expect(seasonTarget("10-20 min", "Full-Body Mobility Flow", "preseason")).toBe("10-20 min");
  });
});

describe("the week in each season", () => {
  it("is untouched off-season: the same days object comes back", () => {
    const days = getWorkoutDays(WEEK);
    expect(isDefaultProfile(profile({ season: "offSeason" }))).toBe(true);
    expect(adaptWorkoutDays(days, WEEK, profile({ season: "offSeason" }))).toBe(days);
  });

  it("drops a set on lifts in season and says why on the day", () => {
    const day = monday(profile({ season: "inSeason" }));
    expect(day.targets?.["Hip Thrust"]).toBe("3x8");
    expect(day.targets?.["Lateral Band Walks"]).toBe("2-3x10-15 each side");
    expect(day.adjustNote).toContain("In season");
    expect(day.exercises).toEqual(getWorkoutDays(WEEK).find((d) => d.day === "Monday")!.exercises);
  });

  it("drops a set on jumps in season but not in preseason", () => {
    expect(tuesday(profile({ season: "inSeason" })).targets?.["Box Jumps"]).toBe("3x3");
    const preseason = tuesday(profile({ season: "preseason" }));
    expect(preseason.targets?.["Box Jumps"]).toBe("4x3");
    expect(preseason.adjustNote ?? "").not.toContain("Preseason");
  });

  it("a lighter week in season is less than in season alone, and never below 2 sets", () => {
    const lighter = { deload: true, days: {} };
    const sets = (target: string | undefined) => Number(target?.split("x")[0]);
    for (const week of [2, 6, 10, 14, 18]) {
      const days = getWorkoutDays(week);
      const inSeason = adaptWorkoutDays(days, week, profile({ season: "inSeason" }));
      const both = adaptWorkoutDays(days, week, profile({ season: "inSeason", adjust: lighter }));
      inSeason.forEach((day, index) => {
        day.exercises.forEach((exercise) => {
          const usual = sets(day.targets?.[exercise]);
          const low = sets(both[index].targets?.[exercise]);
          if (!Number.isFinite(usual) || !/^\d+x/.test(day.targets?.[exercise] ?? "")) return;
          expect(low, `${week} ${day.day} ${exercise}`).toBeLessThanOrEqual(usual);
          expect(low, `${week} ${day.day} ${exercise}`).toBeGreaterThanOrEqual(Math.min(2, usual));
          if (usual > 2) expect(low, `${week} ${day.day} ${exercise}`).toBeLessThan(usual);
        });
      });
    }
    // Week 14 deadlift: 4-5x5 as written, 4x5 in season, 3x5 on a lighter week in season.
    const deadlift = (p: TrainingProfile) =>
      adaptWorkoutDays(getWorkoutDays(14), 14, p).find((day) => day.day === "Monday")!.targets?.["Trap Bar Deadlift or RDL"];
    expect(deadlift(profile({ season: "inSeason" }))).toBe("4x5");
    expect(deadlift(profile({ season: "inSeason", adjust: lighter }))).toBe("3x5");
    const day = monday(profile({ season: "inSeason", adjust: lighter }));
    expect(day.adjustNote).toContain("Lighter week");
    expect(day.adjustNote).toContain("In season");
  });

  it("leaves a coach's own program alone", () => {
    const coachDay = { day: "Monday", title: "Coach day", minutes: "45", notes: "", exercises: ["Hip Thrust"], targets: { "Hip Thrust": "5x5" } };
    const [day] = adaptWorkoutDays([coachDay], WEEK, profile({ season: "inSeason" }), { coachProgram: true });
    expect(day.targets?.["Hip Thrust"]).toBe("5x5");
    expect(day.adjustNote).toBeUndefined();
  });
});

describe("the season on the saved profile", () => {
  it("is read from the account and ignored when it isn't a season", () => {
    const row = { training_level: "intermediate", sore_areas: [], age_group: null, weekly_schedule: {}, season_phase: "inSeason" };
    expect(profileFromRow(row)?.season).toBe("inSeason");
    expect(profileFromRow({ ...row, season_phase: "playoffs" })?.season).toBeUndefined();
    expect(profileFromRow({ ...row, season_phase: null })?.season).toBeUndefined();
    expect(parseTrainingProfile({ season: "preseason" }).season).toBe("preseason");
  });

  it("is only written once the athlete has one", () => {
    expect(profileToRow(profile({ season: "preseason" })).season_phase).toBe("preseason");
    expect(profileToRow(DEFAULT_TRAINING_PROFILE)).not.toHaveProperty("season_phase");
  });
});
