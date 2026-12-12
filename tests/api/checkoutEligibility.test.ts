import { NextRequest } from "next/server";
import { afterEach, expect, test, vi } from "vitest";
import { POST } from "@/app/api/billing/checkout/route";

const state = vi.hoisted(() => ({ failure: "", referred: false, returning: false }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "fixture" } } }) },
    from: (table: string) => ({
      select() { return this; },
      eq() { return this; },
      async maybeSingle() {
        if (table === state.failure) return { error: { message: "unavailable" }, data: null };
        const row = table === "referrals"
          ? state.referred && { id: "ref" }
          : state.returning && { stripe_subscription_id: "prior" };
        return { data: row || null, error: null };
      }
    })
  })
}));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function checkout(failure = "", referred = false, returning = false) {
  Object.assign(state, { failure, referred, returning });
  for (const name of ["STRIPE_SECRET_KEY", "STRIPE_PRICE_ID", "STRIPE_WEBHOOK_SECRET", "BILLING_SECRET"])
    vi.stubEnv(name, "fixture");
  const stripe = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ url: "https://example.invalid" }));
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
