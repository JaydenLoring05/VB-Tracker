import type { SupabaseClient, User } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import { needsSetup, saveNameFromAccount } from "@/lib/accountSetup";

function fakeSupabase(displayName: string | null) {
  const upsert = vi.fn().mockResolvedValue({ error: null });
  const client = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { display_name: displayName } }) }) }),
      upsert
    })
  };
  return { client: client as unknown as SupabaseClient, upsert };
}

const user = (user_metadata: Record<string, unknown>) => ({ id: "u1", user_metadata }) as unknown as User;

describe("needsSetup", () => {
  it("is true only for an account flagged at sign-up", () => {
    expect(needsSetup({ setup_pending: true })).toBe(true);
    expect(needsSetup({ setup_pending: null })).toBe(false);
    expect(needsSetup({})).toBe(false);
    expect(needsSetup(undefined)).toBe(false);
  });
});

describe("saveNameFromAccount", () => {
  it("saves the name typed at sign-up", async () => {
    const { client, upsert } = fakeSupabase(null);
    await saveNameFromAccount(client, user({ full_name: "Ava Reed" }));
    expect(upsert).toHaveBeenCalledWith({ user_id: "u1", display_name: "Ava Reed" }, { onConflict: "user_id" });
  });

  it("never overwrites a name that is already there", async () => {
    const { client, upsert } = fakeSupabase("Coach's spelling");
    await saveNameFromAccount(client, user({ full_name: "Ava Reed" }));
    expect(upsert).not.toHaveBeenCalled();
  });

  it("does nothing without a user or a name", async () => {
    const { client, upsert } = fakeSupabase(null);
    await saveNameFromAccount(client, null);
    await saveNameFromAccount(client, user({}));
    expect(upsert).not.toHaveBeenCalled();
  });
});
