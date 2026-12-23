const FIRST_DAY_MS = 24 * 60 * 60 * 1000;

/** "Welcome back" is wrong for someone who signed up minutes ago. */
export function greetingFor(accountCreatedAt: string | null | undefined, now: Date = new Date()): string {
  const created = accountCreatedAt ? Date.parse(accountCreatedAt) : NaN;
  return !Number.isNaN(created) && now.getTime() - created < FIRST_DAY_MS ? "Welcome" : "Welcome back";
}
