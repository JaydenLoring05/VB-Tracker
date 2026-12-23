import { NextRequest } from "next/server";
import { afterEach, expect, test, vi } from "vitest";
import { POST } from "@/app/api/billing/invite-week/route";

const DAY = 24 * 60 * 60;
const NOW = 1_800_000_000;
const state = vi.hoisted(() => ({ user: true, invited: true, subscriptionId: "sub_1" as string | null, failure: "" }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user ? { id: "me" } : null } }) },
    from: (table: string) => ({
      select() { return this; },
      eq() { return this; },
      limit() { return this; },
      async maybeSingle() {
        if (table === state.failure) return { data: null, error: { message: "unavailable" } };
        if (table === "referrals") return { data: state.invited ? { id: "ref" } : null, error: null };
        return { data: { stripe_subscription_id: state.subscriptionId }, error: null };
      }
    })
  })
}));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });

async function claim(subscription: Record<string, unknown>, overrides: Partial<typeof state> = {}, updateStatus = 200) {
  Object.assign(state, { user: true, invited: true, subscriptionId: "sub_1", failure: "" }, overrides);
  vi.useFakeTimers({ now: NOW * 1000, toFake: ["Date"] });
  for (const name of ["STRIPE_SECRET_KEY", "STRIPE_PRICE_ID", "STRIPE_WEBHOOK_SECRET", "BILLING_SECRET"]) vi.stubEnv(name, "fixture");
  const stripe = vi.fn(async (_url: string, init: RequestInit) =>
    init.method === "POST" ? Response.json({}, { status: updateStatus }) : Response.json(subscription)
  );
  vi.stubGlobal("fetch", stripe);
  const response = await POST(new NextRequest("https://example.invalid/api/billing/invite-week", { method: "POST" }));
  const update = stripe.mock.calls.find(([, init]) => init.method === "POST");
  return { response, body: await response.json(), stripe, update, form: update && new URLSearchParams(String(update[1].body)) };
}

test.each([
  ["trialing", { status: "trialing", trial_end: NOW + 3 * DAY }, NOW + 10 * DAY],
  ["active", { status: "active", current_period_end: NOW + 20 * DAY }, NOW + 27 * DAY],
  ["active, period on the item", { status: "active", items: { data: [{ current_period_end: NOW + 20 * DAY }] } }, NOW + 27 * DAY]
])("moves the next charge back 7 days without charging: %s", async (_name, subscription, expected) => {
  const { body, form } = await claim(subscription);
  expect(Object.fromEntries(form!)).toEqual({
    trial_end: String(expected),
    proration_behavior: "none",
    "metadata[invite_week]": "1"
  });
  expect(body).toEqual({ ok: true, result: "added", nextChargeAt: new Date(expected * 1000).toISOString() });
});

test.each([
  ["already used", { status: "active", current_period_end: NOW + DAY, metadata: { invite_week: "1" } }, "used"],
  ["set to cancel", { status: "active", current_period_end: NOW + DAY, cancel_at_period_end: true }, "none"],
  ["payment failed", { status: "past_due", current_period_end: NOW + DAY }, "none"],
  ["canceled", { status: "canceled", current_period_end: NOW + DAY }, "none"]
])("leaves the subscription alone: %s", async (_name, subscription, result) => {
  const { body, update } = await claim(subscription);
  expect(update).toBeUndefined();
  expect(body.result).toBe(result);
});

test.each([{ invited: false }, { subscriptionId: null }])("never asks Stripe without a friend and a plan: %o", async (overrides) => {
  const { body, stripe } = await claim({}, overrides);
  expect(stripe).not.toHaveBeenCalled();
  expect(body.result).toBe("none");
});

test("refuses signed-out callers and failed reads", async () => {
  expect((await claim({}, { user: false })).response.status).toBe(401);
  expect((await claim({}, { failure: "referrals" })).response.status).toBe(503);
  expect((await claim({}, { failure: "athlete_billing" })).response.status).toBe(503);
});

test("a Stripe error isn't reported as a free week", async () => {
  const { response, body } = await claim({ status: "active", current_period_end: NOW + DAY }, {}, 400);
  expect(response.status).toBe(502);
  expect(body.result).toBeUndefined();
});
