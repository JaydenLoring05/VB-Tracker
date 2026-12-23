import { describe, expect, it } from "vitest";

import { EXPORT_TABLES } from "@/lib/accountData";

describe("data download", () => {
  it("includes the recruiting resume (P-07)", () => {
    expect(EXPORT_TABLES).toContainEqual({ table: "athlete_resumes", column: "athlete_id" });
  });
});
