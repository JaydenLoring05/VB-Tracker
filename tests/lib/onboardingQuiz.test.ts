import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  levelForYearsLifting,
  onboardingSteps,
  SEASON_PHASES,
  weeklyWithPracticeDays,
  YEARS_LIFTING
} from "@/lib/onboardingQuiz";

describe("onboarding quiz (P-03)", () => {
  it("asks an athlete one screen of questions, and a coach only for a team name (S-01)", () => {
    expect(onboardingSteps("athlete")).toEqual(["role", "details", "done"]);
    expect(onboardingSteps("coach")).toEqual(["role", "team", "done"]);
    expect(onboardingSteps(null)).toEqual(onboardingSteps("coach"));
  });

  it("maps years lifting to the plan level", () => {
    expect(levelForYearsLifting("none")).toBe("beginner");
    expect(levelForYearsLifting("under1")).toBe("beginner");
    expect(levelForYearsLifting("1to2")).toBe("intermediate");
    expect(levelForYearsLifting("3plus")).toBe("advanced");
    expect(YEARS_LIFTING.map((option) => option.value)).toEqual(["none", "under1", "1to2", "3plus"]);
  });

  it("marks picked days as practice and keeps lift-elsewhere days", () => {
    expect(
      weeklyWithPracticeDays({ Monday: "practice", Tuesday: "liftClass", Friday: "practice" }, ["Wednesday", "Friday"])
    ).toEqual({ Tuesday: "liftClass", Wednesday: "practice", Friday: "practice" });
    expect(weeklyWithPracticeDays({ Tuesday: "liftClass" }, ["Tuesday"])).toEqual({ Tuesday: "practice" });
    expect(weeklyWithPracticeDays({}, [])).toEqual({});
  });
});

describe("schema_v66_onboarding_quiz.sql", () => {
  const sql = readFileSync(path.join(process.cwd(), "supabase/schema_v66_onboarding_quiz.sql"), "utf8");

  it("allows exactly the values the app writes", () => {
    YEARS_LIFTING.forEach((option) => expect(sql).toContain(`'${option.value}'`));
    SEASON_PHASES.forEach((option) => expect(sql).toContain(`'${option.value}'`));
  });

  it("is safe to re-run", () => {
    expect(sql).toMatch(/add column if not exists years_lifting/);
    expect(sql).toMatch(/drop constraint if exists profiles_season_phase_check/);
  });
});
