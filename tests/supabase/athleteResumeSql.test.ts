import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// The resume functions (P-07) are SQL, so unit tests can't run them.
// These read schema_v69 and check the privacy promises the page makes.

const sql = readFileSync(path.join(process.cwd(), "supabase", "schema_v69_athletic_resume.sql"), "utf8");

function functionBody(name: string): string {
  const start = sql.indexOf(`create or replace function public.${name}(`);
  expect(start, name).toBeGreaterThan(-1);
  const end = sql.indexOf("$$;", start);
  return sql.slice(start, end);
}

describe("schema_v69 athletic resume", () => {
  it("never lets a client write the link token or publish time", () => {
    expect(sql).toContain("revoke insert, update, delete on public.athlete_resumes from anon, authenticated;");
    const grants = sql.match(/grant (insert|update) \(([^)]*)\)/g) ?? [];
    expect(grants).toHaveLength(2);
    for (const grant of grants) {
      expect(grant).not.toContain("public_token");
      expect(grant).not.toContain("published_at");
    }
  });

  it("only allows web links for the highlight video", () => {
    expect(sql).toMatch(/highlight_url ~\* '\^https\?:\/\//);
  });

  it("lets anyone read a published resume, but only signed-in athletes publish", () => {
    expect(sql).toContain("grant execute on function public.resume_public(text) to anon, authenticated;");
    expect(sql).toContain("grant execute on function public.publish_resume() to authenticated;");
    expect(sql).toContain("grant execute on function public.unpublish_resume() to authenticated;");
    expect(functionBody("unpublish_resume")).toContain("athlete_id = auth.uid()");
  });

  it("keeps athletes under 13 off the public page", () => {
    expect(functionBody("publish_resume")).toContain("under_13 is true");
    expect(functionBody("resume_public")).toContain("under_13 is true");
  });

  it("never returns pain, sleep, soreness, weight, notes, the account email or the team", () => {
    const body = functionBody("resume_public").replace(/--.*$/gm, "");
    for (const field of ["knee_pain", "shoulder_pain", "soreness", "sleep", "energy", "body_weight", "notes", "guardian", "team", "auth.users"]) {
      expect(body, field).not.toContain(field);
    }
  });
});
