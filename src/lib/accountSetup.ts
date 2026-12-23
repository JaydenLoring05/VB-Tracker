import type { SupabaseClient, User } from "@supabase/supabase-js";

import { nameFromOAuthMetadata } from "@/lib/googleAuth";

/**
 * Set on the account at email sign-up and cleared when onboarding finishes.
 * With email confirmation on, sign-up ends before onboarding starts, so this
 * is how the confirmation link and the next sign-in know to go there instead
 * of the dashboard. Accounts made before this existed don't have it and are
 * left alone.
 */
export const SETUP_PENDING_KEY = "setup_pending";

export function needsSetup(metadata: Record<string, unknown> | null | undefined): boolean {
  return metadata?.[SETUP_PENDING_KEY] === true;
}

/**
 * Copies the name on the account (typed at sign-up, or from Google) to the
 * profile, unless the profile already has one. Best effort: runs as the user,
 * so RLS's "own profile" policy applies.
 */
export async function saveNameFromAccount(supabase: SupabaseClient, user: User | null | undefined) {
  const name = nameFromOAuthMetadata(user?.user_metadata);
  if (!user || !name) return;

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("user_id", user.id)
    .maybeSingle();
  if (profile?.display_name?.trim()) return;

  const { error } = await supabase
    .from("profiles")
    .upsert({ user_id: user.id, display_name: name }, { onConflict: "user_id" });
  if (error) console.error("Failed to save the account name", error);
}
