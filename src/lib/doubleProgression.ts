import { WEIGHT_STEP } from "@/lib/percentOfMax";

/**
 * Double progression (P-04c): "last time → today's target" on each lift.
 *
 * The athlete first earns the reps, then the weight. At a weight, they work
 * up to the top of the rep range on every set; once they have it, the weight
 * goes up one step and the reps start again at the bottom of the range.
 * Bodyweight work climbs a rep at a time and holds climb five seconds at a
 * time, both up to the top of the range and no further.
 *
 * Pure: last session's sets and today's prescription in, a target out, so
 * the real session, the demo and the tests all agree.
 */

/** Seconds added to a hold each time, up to the top of the range. */
export const SECONDS_STEP = 5;

export type LoggedSet = { weight: number | null; reps: number | null; seconds?: number | null };

export type TargetRange = {
  /** Fewest sets the prescription asks for ("4-5x5" is 4). */
  sets: number;
  low: number;
  high: number;
  unit: "reps" | "seconds";
};

export type TargetKind = "add-weight" | "add-reps" | "add-seconds" | "hold" | "match";

export type TodayTarget = {
  kind: TargetKind;
  weight: number | null;
  reps: number | null;
  seconds: number | null;
  /** One short sentence saying why, shown under the numbers. */
  reason: string;
};

const finite = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value);

/**
 * Sets and the rep or hold range from a prescription: "4-5x5", "3x8-10",
 * "3x30-45 sec each side", "5x5 @ 75%". Null when there is no "sets x amount"
 * in it ("10-20 min") or the amount is in minutes.
 */
export function parseTargetRange(prescription: string): TargetRange | null {
  const match = prescription.match(/(\d+)(?:\s*-\s*(\d+))?\s*x\s*(\d+)(?:\s*-\s*(\d+))?\s*([a-z]*)/i);
  if (!match) return null;

  const sets = Number(match[1]);
  const low = Number(match[3]);
  const high = Number(match[4] ?? match[3]);
  if (sets < 1 || low < 1 || high < low) return null;

  const word = match[5].toLowerCase();
  if (word.startsWith("min")) return null;
  const unit = word === "s" || word.startsWith("sec") ? "seconds" : "reps";
  return { sets, low, high, unit };
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * Today's target for one exercise, or null when there is nothing honest to
 * say: no earlier sets, a prescription with no range, a percent-of-max
 * target (F-28 already names the weight), or a jump (quality, not more reps).
 */
export function todaysTarget(input: {
  /** Every set of this exercise from the athlete's most recent earlier workout. */
  lastSets: LoggedSet[];
  prescription: string;
  /** Workout Mode shows a weight box for this exercise. */
  takesWeight: boolean;
  /** Logged in seconds (planks, holds, carries). */
  timed: boolean;
  /** Plyometrics and sprints: never chase more reps. */
  jump?: boolean;
  /** A lighter week (F-38): match last time, don't push. */
  deload?: boolean;
}): TodayTarget | null {
  const { lastSets, prescription, takesWeight, timed, jump = false, deload = false } = input;
  if (jump || lastSets.length === 0 || /@\s*\d+(?:\.\d+)?\s*%/.test(prescription)) return null;

  const range = parseTargetRange(prescription);
  if (!range || (range.unit === "seconds") !== timed) return null;

  const weights = takesWeight ? lastSets.map((set) => set.weight).filter(finite).filter((w) => w > 0) : [];
  const topWeight = weights.length > 0 ? Math.max(...weights) : null;
  // Only the working sets count: warm-up sets at a lighter weight don't hold the weight back.
  const working = topWeight != null ? lastSets.filter((set) => set.weight === topWeight) : lastSets;

  if (timed) {
    const held = working.map((set) => set.seconds).filter(finite);
    if (held.length === 0) return null;
    const best = Math.max(...held);
    const shortest = Math.min(...held);

    if (deload) {
      return { kind: "match", weight: topWeight, reps: null, seconds: Math.min(best, range.high), reason: "Lighter week: match last time and stop there." };
    }
    if (shortest >= range.high && held.length >= range.sets) {
      if (topWeight != null) {
        return {
          kind: "add-weight",
          weight: topWeight + WEIGHT_STEP,
          reps: null,
          seconds: range.low,
          reason: `You held ${range.high}s on every set at ${topWeight}. Go up ${WEIGHT_STEP}.`
        };
      }
      return { kind: "hold", weight: null, reps: null, seconds: range.high, reason: `You're at the top of the range. Hold ${range.high}s and make it look easy.` };
    }
    const next = Math.min(range.high, Math.max(range.low, shortest + SECONDS_STEP));
    return {
      kind: "add-seconds",
      weight: topWeight,
      reps: null,
      seconds: next,
      reason: next > shortest ? `${next - shortest} more seconds than your shortest hold last time.` : `Hold ${next}s on every set.`
    };
  }

  const done = working.map((set) => set.reps).filter(finite);
  if (done.length === 0) return null;
  const fewest = Math.min(...done);

  if (deload) {
    return { kind: "match", weight: topWeight, reps: Math.min(Math.max(...done), range.high), seconds: null, reason: "Lighter week: match last time and stop there." };
  }

  const earnedIt = fewest >= range.high && done.length >= range.sets;

  if (topWeight != null) {
    if (earnedIt) {
      return {
        kind: "add-weight",
        weight: topWeight + WEIGHT_STEP,
        reps: range.low,
        seconds: null,
        reason: `You got ${range.high} on all ${plural(done.length, "set")} at ${topWeight}. Go up ${WEIGHT_STEP}.`
      };
    }
    const next = Math.min(range.high, Math.max(range.low, fewest + 1));
    const reason =
      fewest >= range.high
        ? `Same weight. Get ${range.high} on all ${plural(range.sets, "set")} and the weight goes up next time.`
        : `Same weight. Get ${range.high} on every set and the weight goes up next time.`;
    return { kind: "add-reps", weight: topWeight, reps: next, seconds: null, reason };
  }

  // Bodyweight: a rep at a time up to the top of the range, then own it.
  if (fewest >= range.high) {
    return {
      kind: "hold",
      weight: null,
      reps: fewest,
      seconds: null,
      reason: `You're at the top of the range. Match ${fewest} and make every rep cleaner.`
    };
  }
  const next = Math.min(range.high, Math.max(range.low, fewest + 1));
  return {
    kind: "add-reps",
    weight: null,
    reps: next,
    seconds: null,
    reason: next === fewest + 1 ? "One more than last time, on every set." : `Get ${next} on every set.`
  };
}

/** "155 x 5, 5, 5, 5" when the weight never changed, otherwise each set in full. */
export function formatLastTime(sets: LoggedSet[], format: (set: LoggedSet) => string): string {
  if (sets.length === 0) return "";
  const first = sets[0];
  const sameWeight = finite(first.weight) && sets.every((set) => set.weight === first.weight);
  if (sameWeight && sets.every((set) => finite(set.reps) && !finite(set.seconds))) {
    return `${first.weight} x ${sets.map((set) => set.reps).join(", ")}`;
  }
  return sets.map(format).join(", ");
}

/** Whether a set logged today meets the target. */
export function meetsTarget(set: LoggedSet, target: TodayTarget): boolean {
  if (target.weight != null && !(finite(set.weight) && set.weight >= target.weight)) return false;
  if (target.seconds != null) return finite(set.seconds) && set.seconds >= target.seconds;
  if (target.reps != null) return finite(set.reps) && set.reps >= target.reps;
  return false;
}

type SessionSet = LoggedSet & { exercise: string; session_id: string; set_number: number };

/**
 * Each exercise's sets from the most recent workout it appeared in. `rows`
 * must be newest first (the order Workout Mode already loads them in).
 */
export function lastSessionSetsByExercise<T extends SessionSet>(rows: T[]): Record<string, T[]> {
  const sessionFor: Record<string, string> = {};
  const byExercise: Record<string, T[]> = {};
  for (const row of rows) {
    if (!(row.exercise in sessionFor)) {
      sessionFor[row.exercise] = row.session_id;
      byExercise[row.exercise] = [];
    }
    if (sessionFor[row.exercise] === row.session_id) byExercise[row.exercise].push(row);
  }
  Object.values(byExercise).forEach((sets) => sets.sort((a, b) => a.set_number - b.set_number));
  return byExercise;
}
