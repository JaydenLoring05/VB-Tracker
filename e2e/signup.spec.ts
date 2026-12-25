import { expect, test } from "@playwright/test";

// The landing page says "free, no card"; the form it leads to has to say so too (B-18).
// Opens the form only: nothing is filled in or sent.
test("the sign-up form repeats that starting is free, on the first phone screen", async ({ page }) => {
  // An iPhone screen with the Instagram or Safari bars showing.
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto("/join");
  await page.locator("#main-content").getByRole("link", { name: /free trial/ }).first().click();

  await expect(page.getByRole("heading", { level: 1, name: "Create your account" })).toBeVisible();
  const promise = page.getByText("Your first workout is free. No card needed.");
  await expect(promise).toBeInViewport({ ratio: 1 });

  // Signing in is for people who already have an account, so it doesn't pitch.
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Welcome back" })).toBeVisible();
  await expect(promise).toHaveCount(0);
});
