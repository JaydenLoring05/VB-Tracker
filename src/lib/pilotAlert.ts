import { escapeHtml } from "@/lib/feedback";
import { LEVELS, TRACKING_METHODS, type PilotApplication } from "@/lib/pilotApplication";

// The email that tells us a coach applied on /pilot. Pure helper; the route is
// src/app/api/pilot. Kept out of pilotApplication.ts, which the form ships to
// the browser.

function labelFor(options: readonly { value: string; label: string }[], value: string): string {
  return options.find((option) => option.value === value)?.label ?? value;
}

export function buildPilotAlertEmail(application: PilotApplication): {
  subject: string;
  html: string;
  text: string;
} {
  const details: [string, string][] = [
    ["Coach", application.coachName],
    ["Email", application.email],
    ["Team", application.teamName],
    ["Level", labelFor(LEVELS, application.level)],
    ["Roster size", String(application.rosterSize)],
    ["Tracks with", labelFor(TRACKING_METHODS, application.trackingMethod)],
    ["Notes", application.notes || "none"]
  ];
  const subject = `NextRep pilot application: ${application.teamName}`;
  const intro = "A coach applied for the NextRep pilot. Reply to them at the email below.";
  const text = [intro, "", ...details.map(([label, value]) => `${label}: ${value}`)].join("\n");
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;font-size:15px;color:#1d1b16">
<p>${intro}</p>
<table style="border-collapse:collapse">${details
    .map(
      ([label, value]) =>
        `<tr><td style="padding:2px 12px 2px 0;color:#555;vertical-align:top">${label}</td><td style="white-space:pre-wrap">${escapeHtml(value)}</td></tr>`
    )
    .join("")}</table>
</div>`;
  return { subject, html, text };
}
