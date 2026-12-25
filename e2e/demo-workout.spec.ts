import { expect, test } from "@playwright/test";

import { WORKOUT_CTA_LABELS } from "../src/lib/dashboardCta";

// Matches whichever call to action the athlete dashboard shows today. On a rest
// day (every Sunday) there is no "Start Today's Workout" button, only the quiet
// "Want to train anyway?" link, and both open the demo's Workout Mode.
const WORKOUT_CTA = new RegExp(
  WORKOUT_CTA_LABELS.map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"),
  "i"
);

// The demo version of Workout Mode: real components on
// in-memory sample data. No account, no Supabase, nothing saved.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("nextrep-demo-tour-dismissed", "1"));
  page.on("dialog", (dialog) => dialog.accept());
});

test("Workout Mode logs a set, flags a PR and finishes on /demo", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Athlete view" }).click();
  // The athlete's workout link opens the demo Workout Mode instead of a sign-up prompt.
  await page.locator("#dashboard").getByRole("link", { name: WORKOUT_CTA }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Workout Mode" })).toBeVisible();

  // Last time she got every rep at 155, so today's target is 5 more (P-04c).
  const target = page.getByRole("group", { name: "Last time and today's target" });
  await expect(target).toContainText("155 x 5, 5, 5, 5");
  await expect(target).toContainText("160 x 5");
  await target.getByRole("button", { name: "Use 160 x 5" }).click();
  await expect(page.getByPlaceholder("Weight")).toHaveValue("160");
  await expect(page.getByPlaceholder("Reps")).toHaveValue("5");
  await page.getByRole("button", { name: /Log Set/ }).click();
  await expect(page.getByText("NEW PR")).toBeVisible();
  await expect(page.locator(".target-hit")).toBeVisible();

  await page.getByRole("button", { name: "Finish Workout" }).click();
  await expect(page.getByText(/Workout complete/i)).toBeVisible();

  // The first finished workout offers the invite link (RF-03); the demo has no account to invite from.
  await page.getByRole("button", { name: "Invite a teammate" }).click();
  await expect(page.getByText("Not available in the demo: Inviting a teammate.")).toBeVisible();
  await page.getByRole("button", { name: "Keep exploring" }).click();

  await page.getByRole("button", { name: "Back to Dashboard" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Athlete view" })).toBeVisible();
  await expect(page).toHaveURL(/\/demo$/);
});

test("Workout controls fit narrow phones without horizontal scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/demo");
  await page.getByRole("button", { name: "Workout Mode", exact: true }).click();
  await expect(page.getByPlaceholder("Weight")).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    for (const field of ["Weight", "Reps"]) {
      const box = await page.getByPlaceholder(field).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    }
  }
  // Last time she got every rep at 155, so today's target is 5 more (P-04c).
  const target = page.getByRole("group", { name: "Last time and today's target" });
  await expect(target).toContainText("155 x 5, 5, 5, 5");
  await expect(target).toContainText("160 x 5");
  await target.getByRole("button", { name: "Use 160 x 5" }).click();
  await expect(page.getByPlaceholder("Weight")).toHaveValue("160");
  await expect(page.getByPlaceholder("Reps")).toHaveValue("5");
  await page.getByRole("button", { name: /Log Set/ }).click();
  await expect(page.getByText("NEW PR")).toBeVisible();
  await expect(page.locator(".target-hit")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("the summary opens at the top on a phone, not where Finish Workout was", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/demo");
  await page.getByRole("button", { name: "Workout Mode", exact: true }).click();
  await page.getByPlaceholder("Weight").fill("155");
  await page.getByPlaceholder("Reps").fill("5");
  await page.getByRole("button", { name: /Log Set/ }).click();
  await expect(page.getByRole("button", { name: "Remove set 1" })).toBeVisible();

  const finish = page.getByRole("button", { name: "Finish Workout" });
  await finish.scrollIntoViewIfNeeded();
  // Without a scrolled page this test would pass for the wrong reason.
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  await finish.click();

  await expect(page.getByRole("heading", { name: "Workout Complete" })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
