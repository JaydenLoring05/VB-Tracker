import { SITE_URL } from "@/lib/site";

/**
 * Public athletic resume (P-07). The athlete fills in a short recruiting
 * resume and publishes it at an unlisted link for college coaches. The page
 * adds their measurements and best jumps. The token is made by a database
 * function (schema_v69); "Save as PDF" uses the browser's print dialog.
 */

export const RESUME_LIMITS = {
  fullName: 80,
  position: 40,
  club: 80,
  school: 80,
  highlightUrl: 300,
  contactEmail: 254,
  bio: 280
} as const;

export const RESUME_POSITIONS = [
  "Outside hitter",
  "Opposite",
  "Middle blocker",
  "Setter",
  "Libero",
  "Defensive specialist"
] as const;

const TOKEN = /^[0-9a-f]{24}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** A well-formed resume token in lower case, or null. */
export function parseResumeToken(raw: string | null | undefined): string | null {
  const token = raw?.trim().toLowerCase() ?? "";
  return TOKEN.test(token) ? token : null;
}

export function resumeLink(token: string): string {
  return `${SITE_URL}/resume?t=${encodeURIComponent(token)}`;
}

/** What the athlete types into the Settings form. Every field is a string. */
export type ResumeForm = {
  fullName: string;
  gradYear: string;
  position: string;
  club: string;
  school: string;
  highlightUrl: string;
  contactEmail: string;
  bio: string;
};

export const EMPTY_RESUME_FORM: ResumeForm = {
  fullName: "",
  gradYear: "",
  position: "",
  club: "",
  school: "",
  highlightUrl: "",
  contactEmail: "",
  bio: ""
};

/** The row saved in `athlete_resumes` (fields only; the token is set by publish_resume()). */
export type ResumeRow = {
  full_name: string | null;
  grad_year: number | null;
  position: string | null;
  club: string | null;
  school: string | null;
  highlight_url: string | null;
  contact_email: string | null;
  bio: string | null;
};

export type ResumeErrors = Partial<Record<keyof ResumeForm, string>>;

function clean(value: string, max: number): string | null {
  const text = value.replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max) : null;
}

/** Grad years a recruiting resume makes sense for: a few years back to eight ahead. */
export function gradYearRange(now: Date = new Date()): { min: number; max: number } {
  const year = now.getFullYear();
  return { min: year - 6, max: year + 8 };
}

/**
 * A highlight link that is safe to put in an <a href>: http or https only, so
 * a "javascript:" link can never run. "hudl.com/v/abc" gets https:// added.
 */
export function normalizeHighlightUrl(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!url.hostname.includes(".") || /\s/.test(withScheme)) return null;
  const href = url.toString();
  return href.length <= RESUME_LIMITS.highlightUrl ? href : null;
}

/** "YouTube", "Hudl" or "Vimeo" for the link's label, or null for any other site. */
export function highlightSite(url: string): string | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
  if (host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com")) return "YouTube";
  if (host === "hudl.com" || host.endsWith(".hudl.com")) return "Hudl";
  if (host === "vimeo.com" || host.endsWith(".vimeo.com")) return "Vimeo";
  return null;
}

/** Checks the form and returns the row to save, or the errors to show next to each field. */
export function validateResume(
  form: ResumeForm,
  now: Date = new Date()
): { ok: true; row: ResumeRow } | { ok: false; errors: ResumeErrors } {
  const errors: ResumeErrors = {};

  let gradYear: number | null = null;
  const yearText = form.gradYear.trim();
  if (yearText) {
    const { min, max } = gradYearRange(now);
    const year = /^\d{4}$/.test(yearText) ? Number(yearText) : NaN;
    if (!(year >= min && year <= max)) errors.gradYear = `Enter a year from ${min} to ${max}.`;
    else gradYear = year;
  }

  const highlightUrl = normalizeHighlightUrl(form.highlightUrl);
  if (form.highlightUrl.trim() && !highlightUrl) {
    errors.highlightUrl = "Paste the full link, like https://youtu.be/… or https://www.hudl.com/…";
  }

  const contactEmail = form.contactEmail.trim() || null;
  if (contactEmail && (contactEmail.length > RESUME_LIMITS.contactEmail || !EMAIL.test(contactEmail))) {
    errors.contactEmail = "That email doesn't look right.";
  }

  const bio = form.bio.trim();
  if (bio.length > RESUME_LIMITS.bio) errors.bio = `Keep it under ${RESUME_LIMITS.bio} characters.`;

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    row: {
      full_name: clean(form.fullName, RESUME_LIMITS.fullName),
      grad_year: gradYear,
      position: clean(form.position, RESUME_LIMITS.position),
      club: clean(form.club, RESUME_LIMITS.club),
      school: clean(form.school, RESUME_LIMITS.school),
      highlight_url: highlightUrl,
      contact_email: contactEmail,
      bio: bio ? bio.slice(0, RESUME_LIMITS.bio) : null
    }
  };
}

/** A saved row back into the form's strings. */
export function resumeFormFromRow(row: Partial<ResumeRow> | null | undefined): ResumeForm {
  if (!row) return { ...EMPTY_RESUME_FORM };
  return {
    fullName: row.full_name ?? "",
    gradYear: row.grad_year != null ? String(row.grad_year) : "",
    position: row.position ?? "",
    club: row.club ?? "",
    school: row.school ?? "",
    highlightUrl: row.highlight_url ?? "",
    contactEmail: row.contact_email ?? "",
    bio: row.bio ?? ""
  };
}

// ---- The public page ----

export type PublicResume = {
  fullName: string | null;
  gradYear: number | null;
  position: string | null;
  club: string | null;
  school: string | null;
  /** Always http(s), or null. */
  highlightUrl: string | null;
  contactEmail: string | null;
  bio: string | null;
  updatedAt: string | null;
  heightIn: number | null;
  standingReachIn: number | null;
  blockTouchIn: number | null;
  bestVertical: number | null;
  bestApproach: number | null;
};

function asText(value: unknown, max: number): string | null {
  return typeof value === "string" ? clean(value, max) : null;
}

function asInches(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n > 0 && n < 250 ? n : null;
}

/**
 * Turns resume_public()'s JSON into what the page shows. Null when the link
 * doesn't work (unknown or unpublished token) or the shape is wrong.
 */
export function parsePublicResume(raw: unknown): PublicResume | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const data = raw as Record<string, unknown>;
  const year = typeof data.grad_year === "number" && Number.isInteger(data.grad_year) ? data.grad_year : null;
  const email = asText(data.contact_email, RESUME_LIMITS.contactEmail);
  const updated = typeof data.updated_at === "string" && !Number.isNaN(Date.parse(data.updated_at)) ? data.updated_at : null;

  return {
    fullName: asText(data.full_name, RESUME_LIMITS.fullName),
    gradYear: year,
    position: asText(data.position, RESUME_LIMITS.position),
    club: asText(data.club, RESUME_LIMITS.club),
    school: asText(data.school, RESUME_LIMITS.school),
    highlightUrl: typeof data.highlight_url === "string" ? normalizeHighlightUrl(data.highlight_url) : null,
    contactEmail: email && EMAIL.test(email) ? email : null,
    bio: typeof data.bio === "string" && data.bio.trim() ? data.bio.trim().slice(0, RESUME_LIMITS.bio) : null,
    updatedAt: updated,
    heightIn: asInches(data.height_in),
    standingReachIn: asInches(data.standing_reach_in),
    blockTouchIn: asInches(data.block_touch_in),
    bestVertical: asInches(data.best_vertical),
    bestApproach: asInches(data.best_approach)
  };
}

/** 74 → "6'2\"". Whole or half inches are kept; anything else rounds to the nearest half. */
export function formatHeight(inches: number): string {
  const rounded = Math.round(inches * 2) / 2;
  const feet = Math.floor(rounded / 12);
  const rest = rounded - feet * 12;
  return `${feet}'${Number.isInteger(rest) ? rest : rest.toFixed(1)}"`;
}

/** "122 in" or "118.5 in". */
export function formatInches(inches: number): string {
  return `${Number.isInteger(inches) ? inches : inches.toFixed(1)} in`;
}

/** "Class of 2027 · Outside hitter" from whichever parts are filled in. */
export function resumeSubtitle(resume: Pick<PublicResume, "gradYear" | "position">): string {
  return [resume.gradYear ? `Class of ${resume.gradYear}` : null, resume.position].filter(Boolean).join(" · ");
}
