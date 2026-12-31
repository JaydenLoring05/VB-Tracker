import { NextRequest } from "next/server";
import { afterEach, expect, test, vi } from "vitest";

import { POST } from "@/app/api/billing/parent-checkout/route";

const TOKEN = "a".repeat(48);
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); rpc.mockReset(); });

async function start(result: unknown, token: unknown = TOKEN, origin?: string) {
  for (const name of ["STRIPE_SECRET_KEY", "STRIPE_PRICE_ID", "STRIPE_WEBHOOK_SECRET", "BILLING_SECRET"]) vi.stubEnv(name, "fixture");
  rpc.mockResolvedValue(result);
  const stripe = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ url: "https://example.invalid/pay" }));
  vi.stubGlobal("fetch", stripe);
  const response = await POST(
    new NextRequest("https://example.invalid/api/billing/parent-checkout", {
      method: "POST",
      headers: { host: "example.invalid", ...(origin ? { origin } : {}) },
      body: JSON.stringify({ token })
    })
  );
  return { response, stripe };
}

test("opens a trial for the athlete behind the link, and never sends Stripe the link", async () => {
  const { response, stripe } = await start({ data: { athlete_id: "kid", referred: true, invited: false }, error: null });
  expect(await response.json()).toEqual({ ok: true, url: "https://example.invalid/pay" });
  const sent = String(stripe.mock.calls[0][1].body);
  const form = new URLSearchParams(sent);
  expect(form.get("client_reference_id")).toBe("kid");
  expect(form.get("subscription_data[metadata][user_id]")).toBe("kid");
  expect(form.get("subscription_data[trial_period_days]")).toBe("14");
  expect(form.get("customer_email")).toBeNull();
  expect(sent).not.toContain(TOKEN);
});

test.each([
  ["nothing to offer", { data: null, error: null }, TOKEN],
  ["schema_v70 hasn't run", { data: null, error: { code: "PGRST202", message: "missing" } }, TOKEN],
  ["a broken link", { data: { athlete_id: "kid" }, error: null }, "nope"]
])("no checkout with %s", async (_name, result, token) => {
  const { response, stripe } = await start(result, token);
  expect(response.status).toBe(409);
  expect(stripe).not.toHaveBeenCalled();
});

test.each(["https://elsewhere.invalid", "null"])("refuses a request from %s", async (origin) => {
  const { response, stripe } = await start({ data: { athlete_id: "kid" }, error: null }, TOKEN, origin);
  expect(response.status).toBe(403);
  expect(stripe).not.toHaveBeenCalled();
});
