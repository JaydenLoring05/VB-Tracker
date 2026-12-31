import { describe, expect, it } from "vitest";

import { doneEvents, plannedEvents } from "@/lib/personalCalendar";
import type { CalendarEvent, WorkoutDay } from "@/types";

const day = (name: string, title: string, exercises: string[] = ["Squat"]) =>
  ({ day: name, title, exercises, rest: exercises.length === 0 }) as WorkoutDay;
const plan = [day("Monday", "Lower power"), day("Tuesday", "Rest", [])];
const MONDAY = "2026-12-28";
const TUESDAY = "2026-12-29";
const made_up: CalendarEvent[] = [
  { id: "1", date: TUESDAY, type: "practice", title: "Volleyball Practice" },
  { id: "2", date: TUESDAY, type: "workout", title: "Workout" }
];
const game: CalendarEvent = { id: "g", date: TUESDAY, type: "game", title: "vs Central" };

describe("plannedEvents", () => {
  it("shows the plan's own training days, and nothing on rest days", () => {
    const events = plannedEvents({ dates: [MONDAY, TUESDAY], daysFor: () => plan, weekly: {}, stored: [] });
    expect(events.map((event) => [event.date, event.title])).toEqual([[MONDAY, "Lower power"]]);
  });

  it("ignores the made-up rows older accounts were given, and keeps games", () => {
    const events = plannedEvents({ dates: [MONDAY, TUESDAY], daysFor: () => plan, weekly: {}, stored: [...made_up, game] });
    expect(events.filter((event) => event.date === TUESDAY)).toEqual([game]);
  });

  it("adds practice only on the days the athlete said", () => {
    const events = plannedEvents({ dates: [MONDAY, TUESDAY], daysFor: () => plan, weekly: { Tuesday: "practice" }, stored: [] });
    expect(events.filter((event) => event.type === "practice").map((event) => event.date)).toEqual([TUESDAY]);
  });
});

describe("doneEvents", () => {
  it("counts finished workouts, not planned ones, so a new athlete starts at nothing", () => {
    expect(doneEvents({ dates: [MONDAY, TUESDAY], workoutDates: [], weekly: {}, stored: made_up })).toEqual([]);
    expect(doneEvents({ dates: [MONDAY, TUESDAY], workoutDates: [MONDAY], weekly: {}, stored: [game] })).toEqual([
      game,
      { date: MONDAY, type: "workout" }
    ]);
  });
});
