import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ exchangeCodeForSession: vi.fn(), verifyOtp: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth }) }));

import { GET } from "@/app/auth/callback/route";

const open = async (query: string) =>
  (await GET(new NextRequest(`https://joinnextrep.com/auth/callback?${query}`))).headers.get("location");

const account = (user_metadata: Record<string, unknown>) => ({ data: { user: { id: "u1", user_metadata } }, error: null });

describe("/auth/callback", () => {
  beforeEach(() => vi.resetAllMocks());

  it("sends a newly confirmed account to onboarding", async () => {
    auth.exchangeCodeForSession.mockResolvedValue(account({ setup_pending: true }));
    expect(await open("code=abc")).toBe("https://joinnextrep.com/onboarding");
    auth.verifyOtp.mockResolvedValue(account({ setup_pending: true }));
    expect(await open("token_hash=abc&type=signup")).toBe("https://joinnextrep.com/onboarding");
  });

  it("leaves accounts that are already set up alone", async () => {
    auth.exchangeCodeForSession.mockResolvedValue(account({}));
    expect(await open("code=abc")).toBe("https://joinnextrep.com/");
  });

  it("still sends a password reset to the reset page", async () => {
    auth.verifyOtp.mockResolvedValue(account({ setup_pending: true }));
    expect(await open("token_hash=abc&type=recovery")).toBe("https://joinnextrep.com/auth/reset-password");
  });

  it("tells someone with a used reset link how to get a new one", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    auth.verifyOtp.mockResolvedValue({ data: { user: null }, error: new Error("expired") });
    const location = new URL((await open("token_hash=abc&type=recovery"))!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("authError")).toContain("tap Forgot password");
  });
});
