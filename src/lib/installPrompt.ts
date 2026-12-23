/**
 * The install banner floats over the bottom of the page. On a phone that's where
 * Continue (setup), Start Today's Workout (Today) and Finish (a workout) are, so
 * it waits for a page without a main button there, like Plan or Progress.
 */
export function hidesInstallPrompt(pathname: string): boolean {
  return ["/onboarding", "/dashboard", "/workout"].includes(pathname) || pathname.startsWith("/workout/");
}

// Apps that open links in their own browser, which has no Add to Home Screen.
const IN_APP_BROWSER = /Instagram|FBAN|FBAV|FB_IAB|Barcelona|TikTok|musical_ly|BytedanceWebview|Snapchat|Twitter|LinkedInApp|Pinterest|Line\//i;

/**
 * iOS Safari has no beforeinstallprompt, so it needs written instructions. iPadOS 13+
 * reports itself as a Mac, hence the touch-points check. Other iOS browsers and in-app
 * browsers are skipped: their steps differ, or don't exist, and we would rather show
 * nothing than wrong steps.
 */
export function isIosSafari(userAgent: string, maxTouchPoints: number): boolean {
  const isIos = /iPad|iPhone|iPod/.test(userAgent) || (userAgent.includes("Macintosh") && maxTouchPoints > 1);
  const isOtherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(userAgent);
  return isIos && !isOtherBrowser && !IN_APP_BROWSER.test(userAgent);
}
