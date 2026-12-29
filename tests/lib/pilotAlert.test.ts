import { describe, expect, it } from "vitest";

import { buildPilotAlertEmail } from "@/lib/pilotAlert";
import type { PilotApplication } from "@/lib/pilotApplication";

const application: PilotApplication = {
  coachName: "Coach Carter",
  email: "coach@example.com",
  teamName: "Varsity Girls",
  level: "high_school",
  rosterSize: 14,
  trackingMethod: "paper",
  notes: "We start in August.\nTwo teams."
};

describe("buildPilotAlertEmail", () => {
  it("puts every answer in the email with readable labels", () => {
    const { subject, text, html } = buildPilotAlertEmail(application);
    expect(subject).toBe("NextRep pilot application: Varsity Girls");
    for (const part of [
      "Coach Carter",
      "coach@example.com",
      "Varsity Girls",
      "High school",
      "14",
      "Paper or whiteboard",
      "We start in August.\nTwo teams."
    ]) {
      expect(text).toContain(part);
      expect(html).toContain(part);
    }
  });

  it("says there are no notes instead of leaving a blank", () => {
    expect(buildPilotAlertEmail({ ...application, notes: "" }).text).toContain("Notes: none");
  });

  it("escapes what the coach typed", () => {
    const { html } = buildPilotAlertEmail({
      ...application,
      coachName: "<img src=x onerror=alert(1)>",
      notes: "<a href='https://evil.example'>click</a>"
    });
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<a ");
    expect(html).toContain("&lt;img");
  });
});
