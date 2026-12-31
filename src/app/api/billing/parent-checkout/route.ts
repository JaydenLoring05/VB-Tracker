import { NextResponse, type NextRequest } from "next/server";

import { checkoutFields, readBillingConfig, stripeForm } from "@/lib/billing";
import { loadParentTrialOffer } from "@/lib/parentTrial";
import { SITE_URL } from "@/lib/site";

// A parent starts their athlete's free trial from the private progress link
// (P-12). No sign-in: the link's token is the proof. The subscription belongs
// to the athlete, so /api/billing/webhook unlocks their account as usual. The
// token never goes to Stripe, so the return pages don't carry it.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== request.headers.get("host"))) {
    return json({ ok: false, error: "forbidden" }, 403);
  }

  const config = readBillingConfig(process.env);
  if (!config) return json({ ok: false, error: "billing_off" }, 503);

  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  // Checked again here: the athlete may have started a plan or stopped sharing since the page loaded.
  const offer = await loadParentTrialOffer(body?.token);
  if (!offer) return json({ ok: false, error: "no_offer" }, 409);

  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.stripeSecretKey}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: stripeForm({
      ...checkoutFields({
        priceId: config.priceId,
        userId: offer.athleteId,
        email: null,
        siteUrl: SITE_URL,
        referred: offer.referred,
        invited: offer.invited
      }),
      "subscription_data[metadata][started_by]": "parent",
      success_url: `${SITE_URL}/view?trial=started`,
      cancel_url: `${SITE_URL}/view?trial=closed`
    })
  });

  const session = (await response.json().catch(() => null)) as { url?: string; error?: { message?: string } } | null;
  if (!response.ok || !session?.url) {
    console.error("parent trial: checkout session failed", session?.error?.message ?? response.status);
    return json({ ok: false, error: "checkout_failed" }, 502);
  }
  return json({ ok: true, url: session.url });
}
