/**
 * "Start Today's Workout" on the dashboard goes to /workout, which starts
 * today's workout itself when it was opened from that button. "Start Workout 1"
 * does the same: on a rest day /workout starts the athlete's first workout.
 *
 * It goes through /workout, not straight to a new session, because that page is
 * behind the weekly free limit (AccessGate) and /workout/<id> isn't.
 *
 * Kept in memory on purpose: a refresh, a typed URL or the Back button shows
 * the page and never starts a workout nobody asked for.
 */
const VALID_FOR_MS = 15_000;

let requestedAt: number | null = null;

export function requestStartToday(now: number = Date.now()): void {
  requestedAt = now;
}

/** True if the button was tapped moments ago and the workout hasn't been started yet. */
export function hasStartTodayRequest(now: number = Date.now()): boolean {
  return requestedAt !== null && now - requestedAt >= 0 && now - requestedAt < VALID_FOR_MS;
}

export function clearStartTodayRequest(): void {
  requestedAt = null;
}
