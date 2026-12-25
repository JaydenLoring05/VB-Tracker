import { describe, expect, it } from "vitest";

import { recentPRFor, weeklyCoachNote } from "@/lib/coachNote";

const base = {
  week: 14,
  deload: false,
  repeatWeek: false,
  completionLastWeek: null,
  gameDays: [] as string[],
  recentPR: null,
  isNew: false
};

describe("weeklyCoachNote", () => {
  it("titles the note with the week and phase", () => {
    expect(weeklyCoachNote(base).title).toBe("Week 14 · Power Phase");
    expect(weeklyCoachNote({ ...base, week: 2 }).title).toBe("Week 2 · Foundation Phase");
  });

  it("says one thing about the week when there is nothing personal to add", () => {
    expect(weeklyCoachNote(base).lines).toHaveLength(1);
  });

  it("marks the first and last week of a phase", () => {
    expect(weeklyCoachNote({ ...base, week: 5 }).lines[0]).toContain("Build Phase starts now");
    expect(weeklyCoachNote({ ...base, week: 8 }).lines[0]).toContain("Last week of Build");
    expect(weeklyCoachNote({ ...base, week: 9 }).lines[0]).toContain("Power Phase starts now");
    expect(weeklyCoachNote({ ...base, week: 17 }).lines[0]).toContain("Taper starts now");
    expect(weeklyCoachNote({ ...base, week: 20 }).lines[0]).toContain("Taper.");
  });

  it("gives a brand-new athlete the week 1 note and nothing about last week", () => {
    const note = weeklyCoachNote({ ...base, week: 14, isNew: true, repeatWeek: true, completionLastWeek: 0 });
    expect(note.lines).toHaveLength(1);
    expect(note.lines[0]).toContain("Learn the movements");
  });

  it("puts a lighter week first, then a game, then a missed week, then a PR, then a strong week", () => {
    const everything = {
      ...base,
      deload: true,
      gameDays: ["Friday", "Saturday"],
      repeatWeek: true,
      completionLastWeek: 0.3,
      recentPR: { exercise: "Front Squat", value: "135", unit: "lb" }
    };
    expect(weeklyCoachNote(everything).lines[1]).toContain("drops a set");
    expect(weeklyCoachNote({ ...everything, deload: false }).lines[1]).toContain("Game on Friday and Saturday");
    expect(weeklyCoachNote({ ...everything, deload: false, gameDays: [] }).lines[1]).toContain("30% of last week");
    expect(weeklyCoachNote({ ...everything, deload: false, gameDays: [], repeatWeek: false }).lines[1]).toBe(
      "New best on Front Squat: 135 lb. That's the plan working. Keep showing up."
    );
    expect(weeklyCoachNote({ ...base, completionLastWeek: 0.92 }).lines[1]).toBe("You finished 92% of last week. Do that again.");
  });

  it("stays quiet about an ordinary week", () => {
    expect(weeklyCoachNote({ ...base, completionLastWeek: 0.7 }).lines).toHaveLength(1);
  });
});

describe("recentPRFor", () => {
  const prs = [
    { date: "2026-12-01", exercise: "Old" },
    { date: "2026-12-20", exercise: "Newer" },
    { date: "2026-12-23", exercise: "Newest" }
  ];

  it("picks the newest PR from the last week", () => {
    expect(recentPRFor(prs, "2026-12-25")?.exercise).toBe("Newest");
    expect(recentPRFor(prs, "2026-12-27")?.exercise).toBe("Newest");
  });

  it("gives nothing when the newest is older than a week, or dated after today", () => {
    expect(recentPRFor(prs, "2027-01-05")).toBeNull();
    expect(recentPRFor([{ date: "2026-12-30" }], "2026-12-25")).toBeNull();
  });

  it("gives nothing before the date is known", () => {
    expect(recentPRFor(prs, "")).toBeNull();
  });
});
