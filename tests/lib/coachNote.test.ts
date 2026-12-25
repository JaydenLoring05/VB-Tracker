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

  it("after week 20 says the plan is finished, not taper", () => {
    const note = weeklyCoachNote({ ...base, week: 20, planFinished: true });
    expect(note.title).toBe("20-week plan finished");
    expect(note.lines[0]).toContain("pick a week to restart");
    expect(note.lines.join(" ")).not.toContain("Taper");
    expect(weeklyCoachNote({ ...base, week: 20, planFinished: true, ownProgram: true }).title).toBe("Week 20");
    expect(weeklyCoachNote({ ...base, week: 20 }).lines[0]).toContain("Taper");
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
    expect(weeklyCoachNote({ ...everything, deload: false, today: "Monday" }).lines[1]).toContain("Game on Friday and Saturday");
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

describe("weeklyCoachNote, games", () => {
  it("talks about a game by how close it is", () => {
    expect(weeklyCoachNote({ ...base, gameDays: ["Friday"], today: "Monday" }).lines[1]).toContain("Game on Friday");
    expect(weeklyCoachNote({ ...base, gameDays: ["Friday"], today: "Thursday" }).lines[1]).toBe(
      "Game tomorrow. No jumping or heavy legs today. Stay fresh."
    );
    expect(weeklyCoachNote({ ...base, gameDays: ["Monday"], today: "Monday" }).lines[1]).toBe(
      "Game today. Just loosen up, then go win."
    );
  });

  it("never tells an athlete to get heavy work in early for a game today or tomorrow", () => {
    for (const today of ["Monday", "Sunday"]) {
      const line = weeklyCoachNote({ ...base, gameDays: [today], today }).lines[1];
      expect(line).not.toContain("heavy leg work");
    }
  });
});

describe("weeklyCoachNote on a coach's or starting program", () => {
  it("says nothing about the 20-week plan's phases", () => {
    for (const week of [4, 8, 9, 16, 17]) {
      const note = weeklyCoachNote({ ...base, week, ownProgram: true });
      expect(note.title).toBe(`Week ${week}`);
      expect(note.lines.join(" ")).not.toMatch(/Phase|Foundation|Build|Power|Taper|next week/);
    }
  });

  it("still gives a new athlete the week 1 note, which promises targets on most lifts, not all", () => {
    const note = weeklyCoachNote({ ...base, ownProgram: true, isNew: true });
    expect(note.lines[0]).toContain("most lifts show a target");
  });
});

describe("recentPRFor", () => {
  const prs = [
    { date: "2026-11-01", exercise: "Front Squat" },
    { date: "2026-12-01", exercise: "Front Squat" },
    { date: "2026-12-20", exercise: "Hip Thrust" },
    { date: "2026-12-10", exercise: "Hip Thrust" },
    { date: "2026-12-23", exercise: "Front Squat" }
  ];

  it("picks the newest PR from the last week", () => {
    expect(recentPRFor(prs, "2026-12-25")).toEqual({ date: "2026-12-23", exercise: "Front Squat" });
    expect(recentPRFor(prs, "2026-12-27")?.date).toBe("2026-12-23");
  });

  it("reads the date form the app saves, 12/25/2026", () => {
    const saved = [
      { date: "12/1/2026", exercise: "Front Squat" },
      { date: "12/24/2026", exercise: "Front Squat" }
    ];
    expect(recentPRFor(saved, "2026-12-25")?.date).toBe("12/24/2026");
    expect(recentPRFor(saved, "2027-01-05")).toBeNull();
  });

  it("does not count an exercise's first-ever entry", () => {
    expect(recentPRFor([{ date: "2026-12-24", exercise: "Front Squat" }], "2026-12-25")).toBeNull();
    const two = [
      { date: "2026-12-24", exercise: "Front Squat" },
      { date: "2026-12-24", exercise: "Hip Thrust" },
      { date: "2026-12-02", exercise: "Hip Thrust" }
    ];
    expect(recentPRFor(two, "2026-12-25")?.exercise).toBe("Hip Thrust");
  });

  it("gives nothing when the newest is older than a week, dated after today, or undated", () => {
    expect(recentPRFor(prs, "2027-01-05")).toBeNull();
    expect(
      recentPRFor(
        [
          { date: "2026-12-01", exercise: "Front Squat" },
          { date: "2026-12-30", exercise: "Front Squat" },
          { date: "soon", exercise: "Front Squat" }
        ],
        "2026-12-25"
      )
    ).toBeNull();
  });

  it("gives nothing before the date is known", () => {
    expect(recentPRFor(prs, "")).toBeNull();
  });
});
