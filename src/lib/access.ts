import { hasPaidAccess, type BillingStatus } from "@/lib/billing";

/**
 * Who can start a workout (P-09, replacing P-02's full lock). An athlete
 * without a paid plan is on the free tier: one finished workout a week, with
 * no card. Until they've used it nothing is locked; after that only the
 * training pages show the plan picker, and Today, Progress, check-ins and
 * everything else stay open. Never limited:
 * - anyone while payments are off (Stripe keys not set);
 * - anyone on a team (coaches and their athletes): the team covers them;
 * - anyone whose billing or workouts couldn't be read, rather than locking
 *   out someone who may be paying.
 */

/**
 * Six and a half days, not seven: someone who trains every Monday shouldn't
 * be locked out for starting a few hours earlier than last week.
 */
export const FREE_WORKOUT_EVERY_MS = 6.5 * 24 * 60 * 60 * 1000;

/** When the next free workout opens (ISO), or null when nothing is locked. */
export function nextFreeWorkoutAt(input: {
  billingEnabled: boolean;
  onTeam: boolean;
  status: BillingStatus | null;
  loadFailed: boolean;
  /** When the athlete last finished a workout, or null if they never have. */
  lastFinishedAt: string | null;
  now?: Date;
}): string | null {
  if (!input.billingEnabled || input.onTeam || input.loadFailed) return null;
  if (hasPaidAccess(input.status)) return null;
  const last = input.lastFinishedAt ? Date.parse(input.lastFinishedAt) : NaN;
  if (Number.isNaN(last)) return null;
  const next = last + FREE_WORKOUT_EVERY_MS;
  return next > (input.now ?? new Date()).getTime() ? new Date(next).toISOString() : null;
}

/**
 * The pages behind the weekly limit. A workout already in progress
 * (/workout/<id>) stays open, so nobody loses one halfway through.
 */
const TRAINING_PAGES = ["/workout", "/workouts", "/plan"];

export function isTrainingPage(pathname: string): boolean {
  return TRAINING_PAGES.includes(pathname);
}

/** The line above the plan picker, by why the athlete is seeing it. */
export function paywallMessage(status: BillingStatus | null): string {
  switch (status) {
    case "past_due":
      return "Your last payment didn't go through. Update your card to get your full week back.";
    case "canceled":
      return "Your plan has ended, so you're on one free workout a week. Restart it to get your full week back. Your history is all still here.";
    default:
      return "The free plan is one workout a week. Start your 7-day free trial to train your full week. Cancel before it ends and you pay nothing.";
  }
}
