import { describe, expect, it } from "vitest";

import { isTrainingPage, nextFreeWorkoutAt, paywallMessage } from "@/lib/access";

const now = new Date("2027-01-13T18:00:00Z");
const monday = "2027-01-11T18:00:00.000Z";
// A free athlete who finished a workout two days ago, unless a test says otherwise.
const free = { billingEnabled: true, onTeam: false, loadFailed: false, status: null, lastFinishedAt: monday, now };

describe("nextFreeWorkoutAt (P-09: one free workout a week)", () => {
  it("leaves the week's first workout open, with no card", () => {
    expect(nextFreeWorkoutAt({ ...free, lastFinishedAt: null })).toBeNull();
    expect(nextFreeWorkoutAt({ ...free, lastFinishedAt: "2027-01-04T18:00:00Z" })).toBeNull();
  });

  it("locks the rest of the week once it is finished", () => {
    expect(nextFreeWorkoutAt(free)).toBe("2027-01-18T06:00:00.000Z");
    expect(nextFreeWorkoutAt({ ...free, status: "none" })).not.toBeNull();
  });

  it("opens the same weekday next week, even a few hours earlier", () => {
    expect(nextFreeWorkoutAt({ ...free, now: new Date("2027-01-18T14:00:00Z") })).toBeNull();
    expect(nextFreeWorkoutAt({ ...free, now: new Date("2027-01-17T18:00:00Z") })).not.toBeNull();
  });

  it("puts canceled, past-due and incomplete plans on the free tier", () => {
    for (const status of ["canceled", "past_due", "incomplete"] as const) {
      expect(nextFreeWorkoutAt({ ...free, status }), status).not.toBeNull();
      expect(nextFreeWorkoutAt({ ...free, status, lastFinishedAt: null }), status).toBeNull();
    }
  });

  it("never limits trialing or paying athletes", () => {
    expect(nextFreeWorkoutAt({ ...free, status: "trialing" })).toBeNull();
    expect(nextFreeWorkoutAt({ ...free, status: "active" })).toBeNull();
  });

  it("never limits a team, anyone while payments are off, or anyone we couldn't look up", () => {
    expect(nextFreeWorkoutAt({ ...free, onTeam: true })).toBeNull();
    expect(nextFreeWorkoutAt({ ...free, billingEnabled: false })).toBeNull();
    expect(nextFreeWorkoutAt({ ...free, loadFailed: true })).toBeNull();
  });
});

describe("isTrainingPage", () => {
  it("covers starting a workout and the weekly plan", () => {
    for (const path of ["/workout", "/workouts", "/plan"]) expect(isTrainingPage(path), path).toBe(true);
  });

  it("leaves a workout in progress and everything else open", () => {
    for (const path of ["/workout/abc-123", "/dashboard", "/stats", "/check-in", "/library", "/calendar", "/settings", "/onboarding", "/coach", "/feedback"]) {
      expect(isTrainingPage(path), path).toBe(false);
    }
  });
});

describe("paywallMessage", () => {
  it("says why the athlete is seeing the plan picker", () => {
    expect(paywallMessage("past_due")).toMatch(/card/);
    expect(paywallMessage("canceled")).toMatch(/ended/);
    expect(paywallMessage(null)).toMatch(/one workout a week/);
  });
});
