import { NextRequest } from "next/server";
import { afterEach, expect, test, vi } from "vitest";
import { POST } from "@/app/api/billing/checkout/route";

const state = vi.hoisted(() => ({ failure: "", referred: false, returning: false, invited: false, used: false, stripeDown: false }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "fixture" } } }) },
    from: (table: string) => ({
      column: "",
      select() { return this; },
      eq(column: string) { this.column = column; return this; },
      limit() { return this; },
      async maybeSingle() {
        if (table === state.failure) return { error: { message: "unavailable" }, data: null };
        const row = table === "referrals"
          ? (this.column === "referrer_id" ? state.invited : state.referred) && { id: "ref" }
          : state.returning && { stripe_subscription_id: "prior" };
        return { data: row || null, error: null };
      }
    })
  })
}));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function checkout(failure = "", referred = false, returning = false, invite = {}) {
  Object.assign(state, { failure, referred, returning, invited: false, used: false, stripeDown: false, ...invite });
  for (const name of ["STRIPE_SECRET_KEY", "STRIPE_PRICE_ID", "STRIPE_WEBHOOK_SECRET", "BILLING_SECRET"])
    vi.stubEnv(name, "fixture");
  const stripe = vi.fn(async (url: string, _init: RequestInit) => {
    if (!url.includes("/v1/subscriptions/")) return Response.json({ url: "https://example.invalid" });
    return state.stripeDown
      ? new Response("{}", { status: 500 })
      : Response.json({ metadata: state.used ? { invite_week: "1" } : {} });
  });
  vi.stubGlobal("fetch", stripe);
  const response = await POST(new NextRequest("https://example.invalid/api/billing/checkout", {
    method: "POST", body: JSON.stringify({ plan: "monthly" })
  }));
  return { response, stripe };
}

test.each(["referrals", "athlete_billing"])("no checkout when %s fails", async (table) => {
  const { response, stripe } = await checkout(table);
  expect(stripe).not.toHaveBeenCalled();
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ ok: false, error: "eligibility_unavailable" });
});

test.each([
  { referred: false, returning: false, days: "7" },
  { referred: true, returning: false, days: "14" },
  { referred: true, returning: true, days: null }
])("verified referral=$referred returning=$returning", async ({ referred, returning, days }) => {
  const { response, stripe } = await checkout("", referred, returning);
  expect(response.status).toBe(200);
  expect(stripe).toHaveBeenCalledTimes(1);
  const form = new URLSearchParams(String(stripe.mock.calls[0][1].body));
  expect(form.get("subscription_data[trial_period_days]")).toBe(days);
});

// RF-04: a friend joined with this athlete's code.
test.each([
  { name: "first plan", referred: false, returning: false, invite: {}, days: "14" },
  { name: "first plan, and they were referred too", referred: true, returning: false, invite: {}, days: "21" },
  { name: "restarting, week not used", referred: false, returning: true, invite: {}, days: "7" },
  { name: "restarting, week used before", referred: false, returning: true, invite: { used: true }, days: null },
  { name: "restarting, old plan unreadable", referred: false, returning: true, invite: { stripeDown: true }, days: null }
])("inviter's free week: $name", async ({ referred, returning, invite, days }) => {
  const { response, stripe } = await checkout("", referred, returning, { invited: true, ...invite });
  expect(response.status).toBe(200);
  const form = new URLSearchParams(String(stripe.mock.calls.at(-1)?.[1].body));
  expect(form.get("subscription_data[trial_period_days]")).toBe(days);
  // The mark travels with the new subscription, so the week is never given twice.
  expect(form.get("subscription_data[metadata][invite_week]")).toBe("1");
});
