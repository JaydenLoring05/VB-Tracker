import { expect, test, type Page } from "@playwright/test";

// Workout 1 before sign-up (B-20): no account, kept in this browser. Stops at
// the sign-up form, so nothing is sent.
test.use({ viewport: { width: 390, height: 664 } });

async function answerQuestions(page: Page) {
  await page.getByRole("button", { name: "Setter" }).click();
  await page.getByRole("button", { name: "14-17" }).click();
  await page.getByRole("button", { name: "Less than a year" }).click();
  await page.getByRole("button", { name: "Start workout 1" }).click();
}

async function logSet(page: Page) {
  const weight = page.getByPlaceholder("Weight");
  if (await weight.isVisible()) await weight.fill("45");
  await page.getByPlaceholder("Reps").fill("8");
  await page.getByRole("button", { name: /Log Set/ }).click();
  await expect(page.getByRole("button", { name: "Remove set 1" })).toBeVisible();
}

test("a visitor does workout 1, then is asked for an account to keep it", async ({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/join");
  await page.getByRole("link", { name: "Start workout 1 now" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Start workout 1" })).toBeVisible();

  // All three answers are needed first.
  await page.getByRole("button", { name: "Start workout 1" }).click();
  await expect(page.locator("form").getByRole("alert")).toBeVisible();
  await answerQuestions(page);

  // The first screen shows what to do and where to log it, with nothing on top (B-21).
  const firstExercise = page.locator(".workout-mode-shell h3").first();
  const logButton = page.getByRole("button", { name: /Log Set/ });
  for (const item of [firstExercise, page.getByText(/^Target:/), logButton]) {
    await expect(item).toBeInViewport({ ratio: 1 });
    expect(
      await item.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
      })
    ).toBe(true);
  }
  await logSet(page);

  // A refresh loses nothing.
  await page.reload();
  await expect(page.getByText(/1 set from earlier is saved/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.getByRole("button", { name: "Finish Workout" }).click();
  await expect(page.getByRole("heading", { name: "Workout Complete" })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "Back to Dashboard" })).toHaveCount(0);
  // The ask is on the first screen, not below the numbers.
  await expect(page.getByRole("button", { name: "Save my workout" })).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: "Save my workout" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Save your workout" })).toBeVisible();
  await page.getByRole("link", { name: /Back to your workout/ }).click();
  await expect(page.getByRole("heading", { name: "Workout Complete" })).toBeVisible();
});
