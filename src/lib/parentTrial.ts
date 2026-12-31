import { createClient } from "@supabase/supabase-js";

import { ATHLETE_PLAN, readBillingConfig } from "@/lib/billing";
import { REFERRAL_TRIAL_BONUS_DAYS } from "@/lib/referral";
import { parseViewerToken } from "@/lib/viewerLinks";

/** The trial a parent can start from their athlete's private link (P-12). */
export type ParentTrialOffer = { athleteId: string; referred: boolean; invited: boolean; trialDays: number };

export function parseParentTrialOffer(data: unknown): ParentTrialOffer | null {
  const row = data as { athlete_id?: unknown; referred?: unknown; invited?: unknown } | null;
  if (typeof row?.athlete_id !== "string") return null;
  const referred = row.referred === true;
  const invited = row.invited === true;
  return {
    athleteId: row.athlete_id,
    referred,
    invited,
    trialDays: ATHLETE_PLAN.trialDays + (Number(referred) + Number(invited)) * REFERRAL_TRIAL_BONUS_DAYS
  };
}

/**
 * Server only: it uses BILLING_SECRET. Null when payments are off, there is
 * nothing to offer, or schema_v70 hasn't run, so the page just shows no button.
 */
export async function loadParentTrialOffer(token: unknown): Promise<ParentTrialOffer | null> {
  const config = readBillingConfig(process.env);
  const valid = parseViewerToken(typeof token === "string" ? token : null);
  if (!config || !valid) return null;
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data, error } = await supabase.rpc("parent_trial_offer", { p_secret: config.billingSecret, p_token: valid });
  if (error && error.code !== "PGRST202") console.error("parent trial: could not read the offer", error.message);
  return error ? null : parseParentTrialOffer(data);
}
