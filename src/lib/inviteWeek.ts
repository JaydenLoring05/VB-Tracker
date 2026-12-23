import { REFERRAL_TRIAL_BONUS_DAYS } from "@/lib/referral";

/**
 * The inviter's free week (RF-04). An athlete whose friend signs up with their
 * code gets one free week, once, however many friends join: sign-ups are free
 * to make, so a week for each would let someone train free forever.
 *
 * "Used" is a mark on the Stripe subscription. Checkout copies it to a
 * restarted plan, so canceling and coming back doesn't earn a second week.
 */
export const INVITE_WEEK_KEY = "invite_week";

export type StripeSubscription = {
  status?: string;
  trial_end?: number | null;
  current_period_end?: number | null;
  cancel_at?: number | null;
  cancel_at_period_end?: boolean;
  metadata?: Record<string, string> | null;
  /** Newer Stripe API versions keep the period on the item. */
  items?: { data?: { current_period_end?: number | null }[] };
};

export function inviteWeekUsed(subscription: StripeSubscription): boolean {
  return subscription.metadata?.[INVITE_WEEK_KEY] === "1";
}

/**
 * The Stripe update that moves the next charge back a week, or null when there
 * is nothing to move (used already, not running, or set to cancel). Setting
 * trial_end with no proration is Stripe's way to change a billing date without
 * charging or crediting anyone.
 */
export function inviteWeekUpdate(subscription: StripeSubscription, nowSeconds: number): Record<string, string | number> | null {
  if (inviteWeekUsed(subscription)) return null;
  if (subscription.status !== "trialing" && subscription.status !== "active") return null;
  if (subscription.cancel_at_period_end || subscription.cancel_at) return null;
  const nextCharge =
    subscription.status === "trialing"
      ? subscription.trial_end
      : subscription.current_period_end ?? subscription.items?.data?.[0]?.current_period_end;
  if (!nextCharge || nextCharge <= nowSeconds) return null;
  return {
    trial_end: nextCharge + REFERRAL_TRIAL_BONUS_DAYS * 24 * 60 * 60,
    proration_behavior: "none",
    [`metadata[${INVITE_WEEK_KEY}]`]: "1"
  };
}

/** Reads a subscription from Stripe, or null if it couldn't be read. */
export async function fetchSubscription(stripeSecretKey: string, id: string): Promise<StripeSubscription | null> {
  try {
    const response = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${stripeSecretKey}` }
    });
    if (response.ok) return (await response.json()) as StripeSubscription;
    console.error("billing: could not read the subscription", response.status);
  } catch (error) {
    console.error("billing: could not read the subscription", error);
  }
  return null;
}
