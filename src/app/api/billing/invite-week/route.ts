import { NextResponse, type NextRequest } from "next/server";

import { readBillingConfig, stripeForm } from "@/lib/billing";
import { fetchSubscription, inviteWeekUpdate, inviteWeekUsed } from "@/lib/inviteWeek";
import { createClient } from "@/lib/supabase/server";

// Gives a paying or trialing athlete their free week once a friend has signed
// up with their code (RF-04), by moving their next charge back 7 days. An
// athlete who hasn't started a plan gets the week at checkout instead.
// Safe to call again: the week is marked as used on the Stripe subscription.
// Answers {result: "added" | "used" | "none"}.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) return json({ ok: false, error: "forbidden" }, 403);

  const config = readBillingConfig(process.env);
  if (!config) return json({ ok: false, error: "billing_off" }, 503);

  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) return json({ ok: false, error: "signed_out" }, 401);

  const [invite, billing] = await Promise.all([
    supabase.from("referrals").select("id").eq("referrer_id", user.id).limit(1).maybeSingle(),
    supabase.from("athlete_billing").select("stripe_subscription_id").eq("user_id", user.id).maybeSingle()
  ]);
  if (invite.error || billing.error) return json({ ok: false, error: "eligibility_unavailable" }, 503);
  const subscriptionId = billing.data?.stripe_subscription_id as string | null | undefined;
  if (!invite.data || !subscriptionId) return json({ ok: true, result: "none" });

  const subscription = await fetchSubscription(config.stripeSecretKey, subscriptionId);
  if (!subscription) return json({ ok: false, error: "stripe_failed" }, 502);
  if (inviteWeekUsed(subscription)) return json({ ok: true, result: "used" });

  const update = inviteWeekUpdate(subscription, Math.floor(Date.now() / 1000));
  if (!update) return json({ ok: true, result: "none" });

  const response = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.stripeSecretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
      // Two tabs at once: Stripe answers the second with the first one's result.
      "Idempotency-Key": `invite-week-${subscriptionId}-${update.trial_end}`
    },
    body: stripeForm(update)
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
    console.error("billing: could not add the invite week", body?.error?.message ?? response.status);
    return json({ ok: false, error: "stripe_failed" }, 502);
  }
  return json({ ok: true, result: "added", nextChargeAt: new Date(Number(update.trial_end) * 1000).toISOString() });
}
