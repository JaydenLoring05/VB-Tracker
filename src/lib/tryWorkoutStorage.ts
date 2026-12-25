import { parseTryWorkout, type TryWorkout } from "@/lib/tryWorkout";

export const TRY_WORKOUT_KEY = "nextrep-try-workout";

// Used when localStorage is blocked: lasts until the page reloads, which is
// enough to get from /try through sign-up.
let memoryRaw: string | null = null;

export function readTryWorkout(): TryWorkout | null {
  try {
    return parseTryWorkout(window.localStorage.getItem(TRY_WORKOUT_KEY) ?? memoryRaw);
  } catch {
    return parseTryWorkout(memoryRaw);
  }
}

export function writeTryWorkout(workout: TryWorkout): void {
  const raw = JSON.stringify(workout);
  try {
    window.localStorage.setItem(TRY_WORKOUT_KEY, raw);
    memoryRaw = null;
  } catch {
    memoryRaw = raw;
  }
}

export function clearTryWorkout(): void {
  memoryRaw = null;
  try {
    window.localStorage.removeItem(TRY_WORKOUT_KEY);
  } catch {
    // Nothing stored.
  }
}

/** The visitor wants this workout on their account: TryWorkoutSaver writes it once they're signed in. */
export function requestTryWorkoutSave(): void {
  const workout = readTryWorkout();
  if (workout && !workout.saved) writeTryWorkout({ ...workout, saveRequested: true });
}

/** A random UUID, also on phones too old for crypto.randomUUID (before iOS 15.4). */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}
