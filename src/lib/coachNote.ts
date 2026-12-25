import { getPhase } from "@/data/workoutPlan";

/**
 * The weekly coach note on Today (P-04d): two short sentences, the way a
 * coach would say them on Monday. The first is what this week of the plan is
 * for; the second is about this athlete (a lighter week, a game, how last
 * week went, a new PR). Pure, so the app, the demo and the tests agree.
 */

/** Last week's share of exercises done that earns a "do that again". */
export const STRONG_WEEK = 0.85;
/** A PR this many days old or newer is still worth a mention. */
export const RECENT_PR_DAYS = 7;

export type CoachNote = {
  /** "Week 14 · Power Phase" */
  title: string;
  lines: string[];
};

export type CoachNoteInput = {
  week: number;
  /** A lighter week after poor recovery (F-38). */
  deload: boolean;
  /** Last week was mostly missed, so the plan suggests repeating it (F-38). */
  repeatWeek: boolean;
  /** Share of last week's exercises checked off, or null in week 1 or when unknown. */
  completionLastWeek: number | null;
  /** Weekday names of this week's games, in order. */
  gameDays: string[];
  /** The athlete's newest PR from the last few days, if there is one. */
  recentPR: { exercise: string; value: string; unit: string } | null;
  /** No finished workout yet. */
  isNew: boolean;
};

// First week of each phase in the 20-week plan.
const PHASE_STARTS = [1, 5, 9, 17];
const PHASE_ENDS = [4, 8, 16];

function focusLine(week: number, isNew: boolean): string {
  if (isNew || week <= 1) {
    return "Learn the movements this week and log what you lift. Next time, every lift shows a target built from your own numbers.";
  }
  const starts = PHASE_STARTS.includes(week);
  const ends = PHASE_ENDS.includes(week);

  if (week <= 4) {
    return ends
      ? "Last week of Foundation. The load goes up next week, so make these your cleanest reps yet."
      : "Foundation is about moving well. Land quietly, own every rep, and keep the weights honest.";
  }
  if (week <= 8) {
    if (starts) return "Build Phase starts now. More weight goes on, but only once every rep at the old weight was solid.";
    return ends
      ? "Last week of Build. Finish strong: next week the reps drop and everything gets faster."
      : "Strength weeks. Get every rep on every set and the weight goes up next time.";
  }
  if (week <= 16) {
    if (starts) return "Power Phase starts now. Fewer reps, more speed: move every lift and every jump as fast as you can.";
    return ends
      ? "Last week of Power. Jump like it's match point, then the taper keeps you fresh."
      : "Power weeks. Move the bar fast and stop a set when the speed drops. Quality beats extra reps.";
  }
  return starts
    ? "Taper starts now. Less work on purpose, so you feel fresh when it counts. Don't add extra."
    : "Taper. Keep it short and sharp, then recover. The work is already done.";
}

function listDays(days: string[]): string {
  return days.length <= 1 ? (days[0] ?? "") : `${days.slice(0, -1).join(", ")} and ${days[days.length - 1]}`;
}

function personalLine(input: CoachNoteInput): string | null {
  const { deload, repeatWeek, completionLastWeek, gameDays, recentPR, isNew } = input;
  if (isNew) return null;

  if (deload) return "Your recovery has been low, so every lift drops a set this week. Match last time's numbers and get to bed early.";
  if (gameDays.length > 0) {
    return `Game on ${listDays(gameDays)}. Legs stay fresh the day before, so get your heavy work in early in the week.`;
  }
  if (repeatWeek && completionLastWeek !== null) {
    return `You got through ${Math.round(completionLastWeek * 100)}% of last week. Start with the first workout and build from there.`;
  }
  if (recentPR) {
    return `New best on ${recentPR.exercise}: ${recentPR.value} ${recentPR.unit}. That's the plan working. Keep showing up.`;
  }
  if (completionLastWeek !== null && completionLastWeek >= STRONG_WEEK) {
    return `You finished ${Math.round(completionLastWeek * 100)}% of last week. Do that again.`;
  }
  return null;
}

export function weeklyCoachNote(input: CoachNoteInput): CoachNote {
  const week = Math.max(1, Math.floor(input.week));
  const personal = personalLine(input);
  return {
    title: `Week ${week} · ${getPhase(week).name}`,
    lines: personal ? [focusLine(week, input.isNew), personal] : [focusLine(week, input.isNew)]
  };
}

/** The newest PR dated within the last RECENT_PR_DAYS days of `today` (both ISO dates), or null. */
export function recentPRFor<T extends { date: string }>(prs: T[], today: string): T | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  const cutoff = new Date(Date.parse(`${today}T00:00:00Z`) - RECENT_PR_DAYS * 86_400_000).toISOString().slice(0, 10);
  const recent = prs.filter((pr) => pr.date.slice(0, 10) >= cutoff && pr.date.slice(0, 10) <= today);
  if (recent.length === 0) return null;
  return recent.reduce((newest, pr) => (pr.date > newest.date ? pr : newest));
}
