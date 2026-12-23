/**
 * The install banner floats over the bottom of the page. On a phone that's where
 * Continue (setup), Start Today's Workout (Today) and Finish (a workout) are, so
 * it waits for a page without a main button there, like Plan or Progress.
 */
export function hidesInstallPrompt(pathname: string): boolean {
  return ["/onboarding", "/dashboard", "/workout"].includes(pathname) || pathname.startsWith("/workout/");
}
