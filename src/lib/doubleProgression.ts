import { estimateOneRepMax, WEIGHT_STEP } from "@/lib/percentOfMax";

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
/** Under this weight the step is 2.5, not 5. */
export const SMALL_STEP_BELOW = 50;
export const SMALL_WEIGHT_STEP = 2.5;
/** A step bigger than this share of the weight is too big a jump: add reps instead. */
export const MAX_STEP_SHARE = 0.1;
/** How far past the top of the range reps may go when the weight can't. */
export const EXTRA_REPS = 3;
/** After this many days away, match last time before pushing again. */
export const MATCH_AFTER_DAYS = 14;
/** After this many days away, last time is no longer a fair target at all. */
export const RESTART_AFTER_DAYS = 42;
/** A set this many times heavier than the working weight is a one-off or a typo. */
export const OUTLIER_FACTOR = 1.5;

export type LoggedSet = {
  weight: number | null;
  reps: number | null;
  seconds?: number | null;
  /** When the set was logged, if known. */
  created_at?: string | null;
};

export type TargetRange = {
  /** Fewest sets the prescription asks for ("4-5x5" is 4). */
  sets: number;
  low: number;
  high: number;
  unit: "reps" | "seconds";
};

export type TargetKind = "add-weight" | "add-reps" | "add-seconds" | "hold" | "match" | "lighter" | "restart";

export type TodayTarget = {
  kind: TargetKind;
  /** All three are null for "restart": last time is shown, with no numbers to chase. */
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
 * The weight the athlete really worked at: the heaviest weight with at
 * least the prescribed number of sets, or else the weight with the most
 * sets. A set far heavier than the one below it (a one-off, or a typo)
 * never becomes the working weight.
 */
export function workingWeight(sets: LoggedSet[], minSets: number, minReps = 0): number | null {
  const counts = new Map<number, number>();
  const fewest = new Map<number, number>();
  sets.forEach((set) => {
    if (!finite(set.weight) || set.weight <= 0) return;
    counts.set(set.weight, (counts.get(set.weight) ?? 0) + 1);
    const done = finite(set.reps) ? set.reps : 0;
    fewest.set(set.weight, Math.min(fewest.get(set.weight) ?? done, done));
  });
  if (counts.size === 0) return null;
  const weights = [...counts.keys()].sort((a, b) => a - b);
  const enough = weights.filter((weight) => (counts.get(weight) ?? 0) >= minSets);
  if (enough.length > 0) return enough[enough.length - 1];
  // No weight has the full sets. Take the most-used; among equals (sets that
  // ramp up, 95, 135, 155, 175) the heaviest that isn't a leap from the one
  // below it and was done for about the prescribed reps, so the top set of a
  // ramp counts and a typo or a heavy single doesn't.
  const most = Math.max(...counts.values());
  const tied = weights.filter((weight) => counts.get(weight) === most);
  const steady = tied.filter((weight, index) => {
    if (index === 0) return true;
    return weight <= weights[weights.indexOf(weight) - 1] * OUTLIER_FACTOR;
  });
  for (let index = steady.length - 1; index >= 0; index--) {
    if ((fewest.get(steady[index]) ?? 0) >= minReps) return steady[index];
  }
  // Nothing was done for those reps: the heaviest weight done for the most reps.
  const mostReps = Math.max(...steady.map((weight) => fewest.get(weight) ?? 0));
  return steady.filter((weight) => (fewest.get(weight) ?? 0) === mostReps).pop() ?? tied[0];
}

/** Whole days between the newest of these sets and `now`, or null when no set has a date. */
export function daysSinceSets(sets: LoggedSet[], now: Date): number | null {
  const times = sets.map((set) => (set.created_at ? Date.parse(set.created_at) : Number.NaN)).filter(Number.isFinite);
  if (times.length === 0) return null;
  return Math.max(0, Math.floor((now.getTime() - Math.max(...times)) / 86_400_000));
}

/** The step up from a weight, or null when any step would be too big a jump. */
function stepFor(weight: number): number | null {
  const step = weight < SMALL_STEP_BELOW ? SMALL_WEIGHT_STEP : WEIGHT_STEP;
  return step <= weight * MAX_STEP_SHARE ? step : null;
}

/** A weight the athlete can expect to get `reps` with, from a set of fewer reps. Always lighter. */
function weightForMoreReps(weight: number, repsDone: number, reps: number): number | null {
  const max = estimateOneRepMax(weight, repsDone);
  if (max == null) return null;
  const step = weight < SMALL_STEP_BELOW ? SMALL_WEIGHT_STEP : WEIGHT_STEP;
  const lighter = Math.floor(max / (1 + reps / 30) / step) * step;
  return lighter > 0 && lighter < weight ? lighter : null;
}

/**
 * Today's target for one exercise, or null when there is nothing honest to
 * say: no earlier sets, a prescription with no range, a percent-of-max
 * target (F-28 already names the weight), or a jump (quality, not more reps).
 *
 * When in doubt the target holds or goes down, never up: after time off, on
 * a lighter week or in the taper, when today asks for many more reps than
 * last time, and on light or shoulder-prehab lifts where a plate is a big jump.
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
  /** A lighter week (F-38) or the taper: match last time, don't push. */
  deload?: boolean;
  /** Small prehab lifts (rotator cuff, shoulder blades): reps may go up, the weight never does. */
  holdWeight?: boolean;
  /** For time off. Without it, or without dates on the sets, last time counts as recent. */
  now?: Date;
}): TodayTarget | null {
  const { lastSets, prescription, takesWeight, timed, jump = false, deload = false, holdWeight = false, now } = input;
  if (jump || lastSets.length === 0 || /@\s*\d+(?:\.\d+)?\s*%/.test(prescription)) return null;

  const range = parseTargetRange(prescription);
  if (!range || (range.unit === "seconds") !== timed) return null;

  const daysAway = now ? daysSinceSets(lastSets, now) : null;
  if (daysAway != null && daysAway > RESTART_AFTER_DAYS) {
    return {
      kind: "restart",
      weight: null,
      reps: null,
      seconds: null,
      reason: `That was ${Math.round(daysAway / 7)} weeks ago. Start lighter than last time and build back up.`
    };
  }
  const rusty = daysAway != null && daysAway > MATCH_AFTER_DAYS;
  const matchReason = rusty
    ? `It's been ${daysAway} days. Match last time before you push again.`
    : "Lighter week: match last time and stop there.";

  const topWeight = takesWeight ? workingWeight(lastSets, range.sets, timed ? 0 : range.low - 1) : null;
  // Only the working sets count: lighter warm-up sets don't hold the weight
  // back, and a heavier one-off doesn't push it up.
  const working = topWeight != null ? lastSets.filter((set) => set.weight === topWeight) : lastSets;

  if (timed) {
    const held = working.map((set) => set.seconds).filter(finite);
    if (held.length === 0) return null;
    const best = Math.max(...held);
    const shortest = Math.min(...held);

    if (deload || rusty) {
      return { kind: "match", weight: topWeight, reps: null, seconds: Math.min(best, range.high), reason: matchReason };
    }
    if (shortest >= range.high && held.length >= range.sets) {
      const step = topWeight != null && !holdWeight ? stepFor(topWeight) : null;
      if (topWeight != null && step != null) {
        return {
          kind: "add-weight",
          weight: topWeight + step,
          reps: null,
          seconds: range.low,
          reason: `You held ${range.high}s on every set at ${topWeight}. Go up ${step}.`
        };
      }
      return {
        kind: "hold",
        weight: topWeight,
        reps: null,
        seconds: range.high,
        reason: `You're at the top of the range. Hold ${range.high}s and make it look easy.`
      };
    }
    // One step at a time, even when last time was far short of the range.
    const next = Math.min(range.high, shortest + SECONDS_STEP);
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
  const most = Math.max(...done);

  if (deload || rusty) {
    return { kind: "match", weight: topWeight, reps: Math.min(most, range.high), seconds: null, reason: matchReason };
  }

  const earnedIt = fewest >= range.high && done.length >= range.sets;

  if (topWeight != null) {
    // Today asks for clearly more reps than last time managed (a new phase,
    // or a bad day): that weight for that many reps would be a guess.
    if (fewest < range.low - 1) {
      const lighter = weightForMoreReps(topWeight, fewest, range.low);
      if (lighter == null) {
        return {
          kind: "restart",
          weight: null,
          reps: null,
          seconds: null,
          reason: `Today is ${range.low} reps a set, more than last time. Go lighter than ${topWeight} and find a weight you can get ${range.low} with.`
        };
      }
      return {
        kind: "lighter",
        weight: lighter,
        reps: range.low,
        seconds: null,
        reason: `Today is ${range.low} reps a set, more than last time's ${fewest}, so the weight comes down.`
      };
    }

    if (earnedIt) {
      const step = holdWeight ? null : stepFor(topWeight);
      if (step != null) {
        return {
          kind: "add-weight",
          weight: topWeight + step,
          reps: range.low,
          seconds: null,
          reason: `You got ${range.high} on all ${plural(done.length, "set")} at ${topWeight}. Go up ${step}.`
        };
      }
      // A plate is too big a jump here: earn more reps at this weight instead.
      const ceiling = range.high + EXTRA_REPS;
      if (fewest >= ceiling) {
        return {
          kind: "hold",
          weight: topWeight,
          reps: ceiling,
          seconds: null,
          reason: `Stay at ${topWeight} and keep ${ceiling} clean. A heavier weight is a big jump from here.`
        };
      }
      return {
        kind: "add-reps",
        weight: topWeight,
        reps: fewest + 1,
        seconds: null,
        reason: `Same weight, one more rep. A heavier weight is a big jump from ${topWeight}.`
      };
    }
    const next = Math.min(range.high, Math.max(range.low, fewest + 1));
    // Only promise more weight where more weight is what comes next.
    const goesUp = !holdWeight && stepFor(topWeight) != null;
    const all = fewest >= range.high ? `all ${plural(range.sets, "set")}` : "every set";
    const reason = goesUp
      ? `Same weight. Get ${range.high} on ${all} and the weight goes up next time.`
      : `Same weight. Get ${range.high} on ${all}.`;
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
  return {
    kind: "add-reps",
    weight: null,
    reps: Math.min(range.high, fewest + 1),
    seconds: null,
    reason: "One more than last time, on every set."
  };
}

/** Whether the target names numbers to chase ("restart" only explains). */
export function hasNumbers(target: TodayTarget): boolean {
  return target.reps != null || target.seconds != null;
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
  if (!hasNumbers(target)) return false;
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
export const MAX_SET_WEIGHT = 1500;
export const MAX_SET_REPS = 100;
export const MAX_SET_SECONDS = 3600;

/**
 * Why a set's numbers can't be saved, or null when they are fine. A typo
 * (10000 lb) or a negative would otherwise become a PR and next time's target.
 */
export function setNumbersProblem(set: { weight: number | null; reps: number | null; seconds: number | null }): string | null {
  const { weight, reps, seconds } = set;
  if (weight != null && !(Number.isFinite(weight) && weight > 0 && weight <= MAX_SET_WEIGHT)) {
    return `Weight must be more than 0 and no more than ${MAX_SET_WEIGHT}. Leave it empty for bodyweight.`;
  }
  if (reps != null && !(Number.isInteger(reps) && reps >= 1 && reps <= MAX_SET_REPS)) {
    return `Reps must be a whole number from 1 to ${MAX_SET_REPS}.`;
  }
  if (seconds != null && !(Number.isFinite(seconds) && seconds >= 1 && seconds <= MAX_SET_SECONDS)) {
    return `Seconds must be from 1 to ${MAX_SET_SECONDS}.`;
  }
  return null;
}

export function lastSessionSetsByExercise<T extends SessionSet>(rows: T[]): Record<string, T[]> {
  const sessionFor: Record<string, string> = {};
  const byExercise: Record<string, T[]> = {};
  for (const row of rows) {
    if (!(row.exercise in sessionFor)) {
      sessionFor[row.exercise] = row.session_id;
      byExercise[row.exercise] = [];
    }
    if (sessionFor[row.exercise] !== row.session_id) continue;
    // One set per set number: a set saved twice (a retry on a bad connection,
    // or two phones) must not look like an extra set and earn more weight.
    if (byExercise[row.exercise].some((set) => set.set_number === row.set_number)) continue;
    byExercise[row.exercise].push(row);
  }
  Object.values(byExercise).forEach((sets) => sets.sort((a, b) => a.set_number - b.set_number));
  return byExercise;
}
