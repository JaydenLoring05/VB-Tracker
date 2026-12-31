import { TrainingLevel, WEEKDAYS, Weekday, WeeklySchedule } from "@/lib/trainingProfile";

/**
 * The athlete setup screen. Until S-01 it was four screens that also asked for
 * equipment, two goals, season phase and season dates; the plan used none of
 * those answers, so only the ones that change the plan are left. Pure helpers
 * so the screen stays thin and every rule is tested.
 *
 * Saved on `profiles`: years_lifting (schema_v66) and practice days in
 * weekly_schedule (schema_v58).
 */

export type OnboardingStep = "role" | "details" | "team" | "done";

/** The steps each role goes through. A coach names a team; an athlete answers one screen. */
export function onboardingSteps(role: "coach" | "athlete" | null): OnboardingStep[] {
  return role === "athlete" ? ["role", "details", "done"] : ["role", "team", "done"];
}

export type YearsLifting = "none" | "under1" | "1to2" | "3plus";

export const YEARS_LIFTING: { value: YearsLifting; label: string; level: TrainingLevel }[] = [
  { value: "none", label: "Never", level: "beginner" },
  { value: "under1", label: "Less than a year", level: "beginner" },
  { value: "1to2", label: "1-2 years", level: "intermediate" },
  { value: "3plus", label: "3+ years", level: "advanced" }
];

/** The plan level that matches the years lifted (same split as the level hints). */
export function levelForYearsLifting(years: YearsLifting): TrainingLevel {
  return YEARS_LIFTING.find((option) => option.value === years)?.level ?? "intermediate";
}

export type SeasonPhase = "offSeason" | "preseason" | "inSeason";

export const SEASON_PHASES: { value: SeasonPhase; label: string; hint: string }[] = [
  { value: "offSeason", label: "Off-season", hint: "No games for a while: the best time to build strength" },
  { value: "preseason", label: "Preseason", hint: "Games start in the next few weeks" },
  { value: "inSeason", label: "In season", hint: "Playing games now" }
];

/**
 * The practice days picked in the quiz, merged into the athlete's regular
 * week (F-38). Days picked become "practice"; practice days not picked are
 * cleared; "lift elsewhere" days are left alone unless picked.
 */
export function weeklyWithPracticeDays(current: WeeklySchedule, practiceDays: Weekday[]): WeeklySchedule {
  const next: WeeklySchedule = {};
  WEEKDAYS.forEach((day) => {
    if (practiceDays.includes(day)) next[day] = "practice";
    else if (current[day] === "liftClass") next[day] = "liftClass";
  });
  return next;
}
