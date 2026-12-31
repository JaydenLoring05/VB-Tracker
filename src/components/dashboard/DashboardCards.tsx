"use client";

import { ArrowRight, Flame, Moon, Snowflake } from "lucide-react";
import Link from "next/link";

import { BadgesLine } from "@/components/dashboard/BadgesLine";
import { CoachNote } from "@/components/dashboard/CoachNote";
import { ChallengeLine } from "@/components/dashboard/ChallengeLine";
import { PushReminderNudge } from "@/components/dashboard/PushReminderNudge";
import { ShareProgressButton } from "@/components/dashboard/ShareProgressButton";
import { TeamNudge } from "@/components/dashboard/TeamNudge";
import { ProgressRing } from "@/components/shared/ProgressRing";
import { statusTone } from "@/components/shared/StatusLabel";
import { useDemo } from "@/context/DemoContext";
import { useTrackerContext } from "@/context/TrackerContext";
import { useFirstWorkoutDay } from "@/hooks/useFirstWorkoutDay";
import { useTodayISO, useTodayName } from "@/hooks/useToday";
import { useTrainingProfile } from "@/hooks/useTrainingProfile";
import { resolveWorkoutDays } from "@/lib/programResolution";
import { getPhase, getWorkoutDays } from "@/data/workoutPlan";
import { usePRs } from "@/hooks/usePRs";
import { useBadges } from "@/hooks/useBadges";
import { useProgression } from "@/hooks/useProgression";
import { useReferrals } from "@/hooks/useReferrals";
import { useStreak } from "@/hooks/useStreak";
import { useRecoveryStats } from "@/hooks/useRecoveryStats";
import { usePushTrainingDays } from "@/hooks/usePushTrainingDays";
import { useStartWorkout } from "@/hooks/useStartWorkout";
import { useWorkoutProgress } from "@/hooks/useWorkoutProgress";
import { checkedInToday } from "@/lib/dailyCheckIn";
import { FIRST_WORKOUT_LABEL, START_WORKOUT_LABEL, todayWorkoutCta } from "@/lib/dashboardCta";
import { exercisePreview, recoveryTipFor } from "@/lib/recoveryTips";
import { requestStartToday } from "@/lib/startToday";

const RECOVERY_COLOR: Record<string, string> = {
  Elite: "var(--green)",
  Good: "var(--green)",
  Caution: "var(--warn)",
  Low: "var(--red)"
};

/**
 * The athlete home screen has one job: today's workout and a big Start button.
 * Recovery, weekly progress and PRs are one summary line each that expand on tap.
 */
export function DashboardCards() {
  const today = useTodayName();
  const todayISO = useTodayISO();
  const { teamOverride, substitutions, workoutDates, dataLoaded } = useTrackerContext();
  const streak = useStreak();
  const { effectiveProfile: trainingProfile } = useTrainingProfile();

  const { recovery, status, history, hasLoggedStats, readinessExplanation } = useRecoveryStats();
  // The demo has no check-in page to open.
  const isDemo = useDemo() !== null;
  const offersCheckIn = !isDemo && dataLoaded && !checkedInToday(history);
  const { week, completedExercises, totalExercises, progress } = useWorkoutProgress();
  const { prs } = usePRs();
  const { openSession } = useStartWorkout();
  const referrals = useReferrals();
  const progression = useProgression(referrals.signups);

  const weekDays = resolveWorkoutDays(getWorkoutDays(week), week, teamOverride, substitutions, trainingProfile);
  const todayWorkout = weekDays.find((day) => day.day === today);
  // Phone reminders only say "time to train" on days this plan trains.
  usePushTrainingDays(weekDays.filter((day) => !day.rest && day.exercises.length > 0).map((day) => day.day));
  const trainingDays = weekDays.filter((day) => !day.rest && day.exercises.length > 0).length;
  const badges = useBadges(trainingDays, referrals.signups);
  const firstDay = useFirstWorkoutDay(weekDays);
  const cta = todayWorkoutCta(todayWorkout, Boolean(openSession), openSession?.id, firstDay !== null);
  // A new athlete who joined on a rest day sees workout 1 here, not "Rest" (B-19).
  const showsFirst = cta.label === FIRST_WORKOUT_LABEL;
  // A workout left open is the one to show, even if the plan rests today.
  const openWorkout = openSession ? weekDays.find((day) => day.day === openSession.day && day.exercises.length > 0) : undefined;
  const heroWorkout = openWorkout ?? (showsFirst && firstDay ? firstDay : todayWorkout);
  const isRestDay = cta.isRestDay && !showsFirst && !openWorkout;
  // Already trained today: let them look before starting a second workout.
  const startsNow = showsFirst || (cta.label === START_WORKOUT_LABEL && !workoutDates.includes(todayISO));
  const ringColor = RECOVERY_COLOR[status.label] ?? "var(--gold)";
  const phase = getPhase(week);
  const recentPRs = prs.slice(0, 3);
  const preview = exercisePreview(heroWorkout?.exercises ?? []);
  const restTip = recoveryTipFor(todayISO);

  return (
    <>
      <section id="dashboard" className="panel today-hero" aria-labelledby="today-title">
        <p className="micro micro-gold">Today &middot; {today}</p>
        <h2 id="today-title" className="today-title">
          {heroWorkout?.title ?? "Rest day"}
        </h2>
        <p className="muted today-meta">
          {isRestDay
            ? "Recovery day. Sleep, mobility and a light walk count."
            : `${heroWorkout?.exercises.length ?? 0} exercises${heroWorkout?.minutes ? ` · ${heroWorkout.minutes} min` : ""}`}
          {streak.current > 0 && (
            <span className="dashboard-streak">
              <Flame size={14} aria-hidden="true" />
              {streak.current}-day streak
            </span>
          )}
          {streak.freezes > 0 && (
            <span
              className="dashboard-streak dashboard-freeze"
              title="A freeze saves your streak if you miss a day. Earn one each week you train 3+ times."
            >
              <Snowflake size={14} aria-hidden="true" />
              {streak.freezes} freeze{streak.freezes === 1 ? "" : "s"}
            </span>
          )}
        </p>
        {streak.frozeYesterday && (
          <p className="muted today-freeze-note">A freeze saved your streak yesterday. Train today to keep it going.</p>
        )}

        {showsFirst && (
          <p className="today-first-note">Your plan rests today, but you don&apos;t have to wait. Here&apos;s workout 1.</p>
        )}

        {isRestDay
          ? restTip && (
              <p className="today-rest-tip">
                <Moon size={18} aria-hidden="true" />
                <span>{restTip}</span>
              </p>
            )
          : preview.shown.length > 0 && (
              <ul className="today-exercises" aria-label={showsFirst ? "Workout 1 exercises" : "Today's exercises"}>
                {preview.shown.map((name) => (
                  <li key={name}>{name}</li>
                ))}
                {preview.more > 0 && <li className="muted">+{preview.more} more</li>}
              </ul>
            )}

        {cta.prominent ? (
          <>
            <Link
              href={cta.href}
              className="btn dashboard-hero-cta"
              onClick={(event) => {
                // A new tab opens the page as usual; only a plain tap starts the workout.
                const newTab = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
                if (startsNow && !newTab) requestStartToday();
              }}
            >
              {cta.label}
              <ArrowRight size={22} aria-hidden="true" />
            </Link>
            {startsNow && (
              <p className="muted today-adjust">
                Something sore, or want another day?{" "}
                <Link href={`${cta.href}#adjust`} className="dashboard-inline-link">
                  Adjust it first
                </Link>
              </p>
            )}
          </>
        ) : (
          <Link href={cta.href} className="dashboard-inline-link">
            {cta.label}
          </Link>
        )}

        <div className="today-level">
          <div className="today-level-row">
            <strong>{progression.level.name}</strong>
            <span className="muted">
              {progression.next
                ? `${progression.xpToNext} XP to ${progression.next.name}`
                : `${progression.xp} XP · top level`}
            </span>
          </div>
          <div
            className="progress-bar"
            role="progressbar"
            aria-label={`Level progress: ${progression.level.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progression.percent}
          >
            <div className="progress-fill" style={{ width: `${progression.percent}%` }} />
          </div>
          <ShareProgressButton
            streak={streak.current}
            levelName={progression.level.name}
            xp={progression.xp}
            badges={badges}
          />
        </div>
      </section>

      <CoachNote />

      <TeamNudge />
      <PushReminderNudge />

      <div className="today-lines">
        {/* One tap to the check-in, in the open: it is the other thing to do each day (S-01). */}
        {offersCheckIn && (
          <Link href="/check-in" className="today-line today-line-link">
            <span className="today-line-label">Daily check-in</span>
            <span className="today-line-value">
              <span className="muted">30 seconds</span>
              <ArrowRight size={18} aria-hidden="true" />
            </span>
          </Link>
        )}

        {hasLoggedStats && (
        <details className="today-line">
          <summary>
            <span className="today-line-label">Recovery</span>
            <span className="today-line-value">
              <strong>{recovery}%</strong>
              <span className={`status status-${statusTone(status.label) ?? "ready"}`}>{status.label}</span>
            </span>
          </summary>

          <div className="today-line-body">
            <div className="dashboard-recovery-body">
              <ProgressRing value={recovery} color={ringColor} size={88}>
                <strong>{recovery}%</strong>
              </ProgressRing>
              <p className="muted">{readinessExplanation ?? status.message}</p>
            </div>
          </div>
        </details>
        )}

        <details className="today-line">
          <summary>
            <span className="today-line-label">This week</span>
            <span className="today-line-value">
              <strong>{progress}%</strong>
              <span className="muted">
                {completedExercises}/{totalExercises} done
              </span>
            </span>
          </summary>

          <div className="today-line-body">
            <p className="muted dashboard-phase-label">
              Week {week} &middot; {phase.name}
            </p>
            <div className="progress-bar" aria-hidden="true">
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
          </div>
        </details>

        <details className="today-line">
          <summary>
            <span className="today-line-label">Recent PRs</span>
            <span className="today-line-value">
              {recentPRs.length > 0 ? (
                <>
                  <strong>
                    {recentPRs[0].value} {recentPRs[0].unit}
                  </strong>
                  <span className="muted">{recentPRs[0].exercise}</span>
                </>
              ) : (
                <span className="muted">None yet</span>
              )}
            </span>
          </summary>

          <div className="today-line-body">
            {recentPRs.length > 0 ? (
              <ul className="dashboard-pr-list">
                {recentPRs.map((pr) => (
                  <li key={pr.id}>
                    <strong>
                      {pr.value} {pr.unit}
                    </strong>
                    <span className="muted"> on {pr.exercise}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">
                PRs are saved automatically when you beat a best in a workout, or you can{" "}
                <Link href="/stats" className="dashboard-inline-link">
                  add one by hand
                </Link>
                .
              </p>
            )}
          </div>
        </details>

        <ChallengeLine />
        <BadgesLine earned={badges} />
      </div>
    </>
  );
}
