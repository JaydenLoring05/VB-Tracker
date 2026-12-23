import { NextResponse, type NextRequest } from "next/server";

import { checkoutFields, parsePlanInterval, priceIdFor, readBillingConfig, stripeForm } from "@/lib/billing";
import { fetchSubscription, inviteWeekUsed } from "@/lib/inviteWeek";
import { SITE_URL } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";

// Starts Stripe Checkout for the athlete plan (F-37, P-02): monthly or annual
// (body {"plan": "monthly" | "annual"}, monthly if missing) after a 7-day free
// trial, or 14 days for an athlete who signed up with a friend's referral code
// (RF-01), plus 7 once a friend has signed up with theirs (RF-04). Off (503) until STRIPE_SECRET_KEY, STRIPE_PRICE_ID,
// STRIPE_WEBHOOK_SECRET and BILLING_SECRET are all set in Vercel. Annual also
// needs STRIPE_ANNUAL_PRICE_ID; without it an annual request gets 409.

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

  const body = (await request.json().catch(() => null)) as { plan?: unknown } | null;
  const priceId = priceIdFor(config, parsePlanInterval(body?.plan));
  if (!priceId) return json({ ok: false, error: "plan_unavailable" }, 409);

  // A successful empty result means no referral. A failed read leaves trial terms unknown.
  const { data: referral, error: referralError } = await supabase.from("referrals").select("id").eq("referred_id", user.id).maybeSingle();

  if (referralError) return json({ ok: false, error: "eligibility_unavailable" }, 503);

  // One free trial per athlete (P-02): anyone who has had a subscription
  // before (canceled, or a failed payment) starts paying right away.
  const { data: previous, error: historyError } = await supabase
    .from("athlete_billing")
    .select("stripe_subscription_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (historyError) return json({ ok: false, error: "eligibility_unavailable" }, 503);

  // A friend signed up with this athlete's code (RF-04): one free week, once.
  const { data: invite, error: inviteError } = await supabase
    .from("referrals")
    .select("id")
    .eq("referrer_id", user.id)
    .limit(1)
    .maybeSingle();

  if (inviteError) return json({ ok: false, error: "eligibility_unavailable" }, 503);

  // If the old plan can't be read, count the week as used: they can still pay,
  // and nobody gets it twice.
  let usedInviteWeek = false;
  if (invite && previous?.stripe_subscription_id) {
    const subscription = await fetchSubscription(config.stripeSecretKey, previous.stripe_subscription_id);
    usedInviteWeek = !subscription || inviteWeekUsed(subscription);
  }

  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.stripeSecretKey}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: stripeForm(checkoutFields({
      priceId,
      userId: user.id,
      email: user.email,
      siteUrl: SITE_URL,
      referred: Boolean(referral),
      invited: Boolean(invite),
      inviteWeekUsed: usedInviteWeek,
      hadPlan: Boolean(previous?.stripe_subscription_id)
    }))
  });

  const session = (await response.json().catch(() => null)) as { url?: string; error?: { message?: string } } | null;
  if (!response.ok || !session?.url) {
    console.error("billing: checkout session failed", session?.error?.message ?? response.status);
    return json({ ok: false, error: "checkout_failed" }, 502);
  }

  return json({ ok: true, url: session.url });
}
