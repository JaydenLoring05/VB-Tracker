/**
 * Which ad or post a new account came from (AD-01). Only the utm_source and
 * utm_campaign tags on our own links are kept, in this browser, and saved on
 * the account at sign-up as `signup_source`. No click IDs, no referrer, no
 * tracking script.
 */

export const SIGNUP_SOURCE_KEY = "nextrep-signup-source";
const MAX_TAG_LENGTH = 40;

/** Lower case, letters, digits, dot, dash and underscore only, so a crafted link can't store free text. */
function cleanTag(value: string | null): string | null {
  const tag = (value ?? "").trim().toLowerCase().replace(/\s+/g, "-");
  return tag.length <= MAX_TAG_LENGTH && /^[a-z0-9][a-z0-9._-]*$/.test(tag) ? tag : null;
}

/** "tiktok/launch" from ?utm_source=tiktok&utm_campaign=launch, "tiktok" without a campaign, else null. */
export function signupSourceFromSearch(search: string): string | null {
  const params = new URLSearchParams(search);
  const source = cleanTag(params.get("utm_source"));
  if (!source) return null;
  const campaign = cleanTag(params.get("utm_campaign"));
  return campaign ? `${source}/${campaign}` : source;
}

/** A stored value, re-checked before it goes on an account. */
export function parseSignupSource(value: string | null | undefined): string | null {
  const [source, campaign, ...rest] = (value ?? "").split("/");
  if (rest.length > 0) return null;
  const cleanSource = cleanTag(source ?? null);
  if (!cleanSource) return null;
  if (campaign === undefined) return cleanSource;
  const cleanCampaign = cleanTag(campaign);
  return cleanCampaign ? `${cleanSource}/${cleanCampaign}` : null;
}
