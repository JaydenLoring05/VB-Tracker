import { describe, expect, it } from "vitest";

import {
  EMPTY_RESUME_FORM,
  formatHeight,
  formatInches,
  gradYearRange,
  highlightSite,
  normalizeHighlightUrl,
  parsePublicResume,
  parseResumeToken,
  resumeFormFromRow,
  resumeLink,
  resumeSubtitle,
  validateResume
} from "@/lib/athleteResume";

const NOW = new Date("2026-11-29T12:00:00Z");
const TOKEN = "0123456789abcdef01234567";

describe("parseResumeToken", () => {
  it("accepts 24 hex characters in any case", () => {
    expect(parseResumeToken(TOKEN)).toBe(TOKEN);
    expect(parseResumeToken(` ${TOKEN.toUpperCase()} `)).toBe(TOKEN);
  });

  it("rejects anything else", () => {
    for (const bad of [null, undefined, "", "abc", `${TOKEN}0`, "z".repeat(24), "0123456789abcdef".repeat(3)]) {
      expect(parseResumeToken(bad)).toBeNull();
    }
  });

  it("builds the page link", () => {
    expect(resumeLink(TOKEN)).toMatch(new RegExp(`/resume\\?t=${TOKEN}$`));
  });
});

describe("normalizeHighlightUrl", () => {
  it("keeps https and http links", () => {
    expect(normalizeHighlightUrl("https://youtu.be/abc123")).toBe("https://youtu.be/abc123");
    expect(normalizeHighlightUrl("http://example.com/v")).toBe("http://example.com/v");
  });

  it("adds https:// to a bare link", () => {
    expect(normalizeHighlightUrl("www.hudl.com/video/3/123")).toBe("https://www.hudl.com/video/3/123");
  });

  it("never allows a link that could run code or isn't a web address", () => {
    for (const bad of ["javascript:alert(1)", "JavaScript:alert(1)", "data:text/html,hi", "mailto:a@b.co", "not a link", "localhost"]) {
      expect(normalizeHighlightUrl(bad), bad).toBeNull();
    }
  });

  it("is null for blank input and very long links", () => {
    expect(normalizeHighlightUrl("   ")).toBeNull();
    expect(normalizeHighlightUrl(`https://example.com/${"a".repeat(300)}`)).toBeNull();
  });
});

describe("highlightSite", () => {
  it("names the common video sites", () => {
    expect(highlightSite("https://youtu.be/x")).toBe("YouTube");
    expect(highlightSite("https://www.youtube.com/watch?v=x")).toBe("YouTube");
    expect(highlightSite("https://m.youtube.com/watch?v=x")).toBe("YouTube");
    expect(highlightSite("https://www.hudl.com/video/x")).toBe("Hudl");
    expect(highlightSite("https://vimeo.com/1")).toBe("Vimeo");
  });

  it("is null for other sites, including look-alikes", () => {
    expect(highlightSite("https://example.com")).toBeNull();
    expect(highlightSite("https://notyoutube.com/x")).toBeNull();
    expect(highlightSite("nope")).toBeNull();
  });
});

describe("validateResume", () => {
  const form = {
    ...EMPTY_RESUME_FORM,
    fullName: "  Jordan   Lee ",
    gradYear: "2028",
    position: "Outside hitter",
    club: "Bay Club 17s",
    school: "",
    highlightUrl: "youtu.be/abc",
    contactEmail: " jordan@example.com ",
    bio: " Six-rotation OH. "
  };

  it("cleans the form into a row", () => {
    const result = validateResume(form, NOW);
    expect(result).toEqual({
      ok: true,
      row: {
        full_name: "Jordan Lee",
        grad_year: 2028,
        position: "Outside hitter",
        club: "Bay Club 17s",
        school: null,
        highlight_url: "https://youtu.be/abc",
        contact_email: "jordan@example.com",
        bio: "Six-rotation OH."
      }
    });
  });

  it("saves an empty form as all nulls", () => {
    const result = validateResume(EMPTY_RESUME_FORM, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) expect(Object.values(result.row).every((value) => value === null)).toBe(true);
  });

  it("flags a grad year out of range, a bad link and a bad email", () => {
    const { min, max } = gradYearRange(NOW);
    const result = validateResume(
      { ...form, gradYear: String(max + 1), highlightUrl: "javascript:alert(1)", contactEmail: "jordan@" },
      NOW
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.gradYear).toContain(String(min));
      expect(result.errors.highlightUrl).toBeTruthy();
      expect(result.errors.contactEmail).toBeTruthy();
    }
    expect(validateResume({ ...form, gradYear: "28" }, NOW).ok).toBe(false);
  });

  it("flags a note that is too long", () => {
    const result = validateResume({ ...form, bio: "a".repeat(281) }, NOW);
    expect(result.ok).toBe(false);
  });

  it("round-trips through resumeFormFromRow", () => {
    const result = validateResume(form, NOW);
    if (!result.ok) throw new Error("expected ok");
    expect(validateResume(resumeFormFromRow(result.row), NOW)).toEqual(result);
    expect(resumeFormFromRow(null)).toEqual(EMPTY_RESUME_FORM);
  });
});

describe("parsePublicResume", () => {
  const raw = {
    full_name: "Jordan Lee",
    grad_year: 2028,
    position: "Setter",
    club: "Bay Club",
    school: null,
    highlight_url: "https://youtu.be/abc",
    contact_email: "jordan@example.com",
    bio: "Hi coach",
    updated_at: "2026-11-20T10:00:00Z",
    height_in: 70,
    standing_reach_in: "90",
    block_touch_in: null,
    best_vertical: 24.5,
    best_approach: 118
  };

  it("reads what resume_public() returns", () => {
    expect(parsePublicResume(raw)).toEqual({
      fullName: "Jordan Lee",
      gradYear: 2028,
      position: "Setter",
      club: "Bay Club",
      school: null,
      highlightUrl: "https://youtu.be/abc",
      contactEmail: "jordan@example.com",
      bio: "Hi coach",
      updatedAt: "2026-11-20T10:00:00Z",
      heightIn: 70,
      standingReachIn: 90,
      blockTouchIn: null,
      bestVertical: 24.5,
      bestApproach: 118
    });
  });

  it("is null for an unknown link", () => {
    expect(parsePublicResume(null)).toBeNull();
    expect(parsePublicResume("x")).toBeNull();
    expect(parsePublicResume([])).toBeNull();
  });

  it("drops an unsafe link, a bad email and nonsense numbers", () => {
    const resume = parsePublicResume({ ...raw, highlight_url: "javascript:alert(1)", contact_email: "nope", height_in: -3, best_vertical: "abc" });
    expect(resume?.highlightUrl).toBeNull();
    expect(resume?.contactEmail).toBeNull();
    expect(resume?.heightIn).toBeNull();
    expect(resume?.bestVertical).toBeNull();
  });
});

describe("formatting", () => {
  it("shows height in feet and inches", () => {
    expect(formatHeight(74)).toBe(`6'2"`);
    expect(formatHeight(72)).toBe(`6'0"`);
    expect(formatHeight(70.5)).toBe(`5'10.5"`);
    expect(formatHeight(70.26)).toBe(`5'10.5"`);
  });

  it("shows inches with at most one decimal", () => {
    expect(formatInches(122)).toBe("122 in");
    expect(formatInches(118.5)).toBe("118.5 in");
    expect(formatInches(26.25)).toBe("26.3 in");
  });

  it("builds the subtitle from what is filled in", () => {
    expect(resumeSubtitle({ gradYear: 2027, position: "Libero" })).toBe("Class of 2027 · Libero");
    expect(resumeSubtitle({ gradYear: null, position: "Libero" })).toBe("Libero");
    expect(resumeSubtitle({ gradYear: null, position: null })).toBe("");
  });
});
