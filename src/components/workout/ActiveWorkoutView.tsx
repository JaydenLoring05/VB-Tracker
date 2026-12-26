"use client";

import { ArrowRight, Check, CheckCircle2, ChevronLeft, ChevronRight, Trophy } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";

import { Celebrate } from "@/components/shared/Celebrate";
import { InlineError } from "@/components/shared/InlineError";
import { Skeleton, SkeletonRegion } from "@/components/shared/Skeleton";
import { useDemo } from "@/context/DemoContext";
import { getWorkoutDays, STANDARD_WARM_UP } from "@/data/workoutPlan";
import { getExerciseNote, getExerciseTarget } from "@/lib/customProgram";
import { formatLastTime, hasNumbers, meetsTarget, parseTargetRange, setNumbersProblem, todaysTarget } from "@/lib/doubleProgression";
import { planIsFinished } from "@/lib/programSchedule";
import { todayISO } from "@/lib/storage";
import { parseTargetPercent, weightForPercent } from "@/lib/percentOfMax";
import { useActiveWorkoutSession } from "@/hooks/useActiveWorkoutSession";
import { useExerciseSubstitutions } from "@/hooks/useExerciseSubstitutions";
import { resolveWorkoutDays } from "@/lib/programResolution";
import { useTrackerContext } from "@/context/TrackerContext";
import { useTeamExercises } from "@/hooks/useTeamExercises";
import { useTrainingProfile } from "@/hooks/useTrainingProfile";
import { cuesFor, measureFor, TeamExercise } from "@/lib/teamExercises";
import { isShoulderPrehab } from "@/lib/trainingProfile";
import { formatSetValue, isJumpExercise, parseTargetSeconds, takesWeight } from "@/lib/exerciseMeasure";
import { fireRestAlert, primeRestAlert } from "@/lib/restAlert";
import { resumeExerciseIndex } from "@/lib/workoutResume";
import { formatDuration } from "@/lib/time";

import { DiscomfortSuggestion } from "./DiscomfortSuggestion";
import { HoldTimer } from "./HoldTimer";
import { RestOverBanner, RestTimer } from "./RestTimer";
import { WorkoutSummary } from "./WorkoutSummary";

const REST_DURATION = 90;
const WEIGHT_INCREMENTS = [5, 10];
const REPS_INCREMENTS = [1, 5];
const SECONDS_INCREMENTS = [5, 15];
const DEFAULT_HOLD_SECONDS = 30;
// The 20-week plan tapers from here: less work on purpose, so targets only match last time.
const TAPER_FROM_WEEK = 17;

function vibrate(pattern: number | number[]) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate(pattern);
  }
}

/** Everything Workout Mode needs from a session: the real Supabase one, or the demo's in-memory one. */
export type WorkoutSessionController = ReturnType<typeof useActiveWorkoutSession>;

export function ActiveWorkoutView({ sessionId }: { sessionId: string }) {
  const controller = useActiveWorkoutSession(sessionId);
  const { exercises: teamExercises } = useTeamExercises();
  return <WorkoutModeView controller={controller} teamExercises={teamExercises} />;
}

const NO_TEAM_EXERCISES: TeamExercise[] = [];

/**
 * The Workout Mode screen. `onExit` replaces the summary's "Back to
 * Dashboard" navigation (the demo uses it to stay on /demo).
 */
export function WorkoutModeView({
  controller,
  onExit,
  onSaveToAccount,
  teamExercises = NO_TEAM_EXERCISES
}: {
  controller: WorkoutSessionController;
  onExit?: () => void;
  /** Set on /try (B-20): there is no account yet, and the summary asks for one to keep the workout. */
  onSaveToAccount?: () => void;
  /** The team's own exercises (F-22), for their cues and reps-or-time. The demo has none. */
  teamExercises?: TeamExercise[];
}) {
  const {
    loading,
    notFound,
    loadError,
    retryLoad,
    session,
    sets,
    previousSets,
    lastSessionSets,
    previousLoaded,
    estimatedMax,
    logSet,
    deleteSet,
    finishWorkout,
    updateSessionRPE
  } = controller;
  const demo = useDemo();
  const router = useRouter();

  const [pickedIndex, setExerciseIndex] = useState(0);
  const [weight, setWeight] = useState("");
  const [reps, setReps] = useState("");
  const [seconds, setSeconds] = useState("");
  const [holdTarget, setHoldTarget] = useState<number | null>(null);
  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);
  const [restSecondsLeft, setRestSecondsLeft] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [finished, setFinished] = useState(false);
  const [finishResult, setFinishResult] = useState<{ durationSeconds: number } | null>(null);
  const [prSetIds, setPrSetIds] = useState<Record<string, boolean>>({});
  const [isLogging, setIsLogging] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [showWarmUp, setShowWarmUp] = useState(false);
  const [showCues, setShowCues] = useState(false);
  const [restOver, setRestOver] = useState(false);
  const restCompleteFiredRef = useRef(false);
  const currentExerciseRef = useRef<string | null>(null);
  const isLoggingRef = useRef(false);
  const isFinishingRef = useRef(false);
  // Sets already saved when this screen opened, so a returning athlete is told they are there.
  const [resumedSetCount, setResumedSetCount] = useState<number | null>(null);
  // True once the athlete has moved, logged or removed anything in this visit.
  const touchedRef = useRef(false);

  const { resolveExercise, setSubstitution } = useExerciseSubstitutions();
  const { teamOverride, substitutions, stats, programStartDate } = useTrackerContext();
  const { effectiveProfile: trainingProfile } = useTrainingProfile();

  const day = useMemo(
    () =>
      session
        ? resolveWorkoutDays(getWorkoutDays(session.week), session.week, teamOverride, substitutions, trainingProfile).find(
            (d) => d.day === session.day
          )
        : undefined,
    [session, teamOverride, substitutions, trainingProfile]
  );

  const resolvedExercises = useMemo(
    () => (day ? day.exercises.map(resolveExercise) : []),
    [day, resolveExercise]
  );

  const showSummary = finished || session?.ended_at != null;

  // The summary replaces the workout on the same page, so the browser keeps the scroll
  // position of the Finish button and "Workout Complete" ends up above the screen.
  // "instant" because the site scrolls smoothly by default.
  useEffect(() => {
    if (finished) window.scrollTo({ top: 0, behavior: "instant" });
  }, [finished]);

  // Coming back to a workout: open on the exercise the athlete had reached, not on the
  // first one with an empty form, which looked like nothing had saved. Runs when the
  // session and its saved sets arrive, and again if the program resolves a moment later
  // (a coach's program loads after the default plan), but never once the athlete has
  // done anything in this visit.
  useEffect(() => {
    if (touchedRef.current || loading || !session || !day) return;
    if (sets.length === 0 || session.ended_at) return;

    setExerciseIndex(
      resumeExerciseIndex(resolvedExercises, sets, (name) => getExerciseTarget(day, session.week, name))
    );
    setResumedSetCount(sets.length);
  }, [loading, session, day, resolvedExercises, sets]);

  useEffect(() => {
    if (!session || showSummary) return;

    // Based on active_seconds + the current open window, not raw
    // started_at, so this doesn't jump to show wall-clock time away when
    // the athlete returns after navigating off this screen.
    const baseActive = session.active_seconds ?? 0;
    const resumedAt = session.resumed_at ? new Date(session.resumed_at).getTime() : null;

    const tick = () => {
      const openWindow = resumedAt ? Math.max(0, Math.floor((Date.now() - resumedAt) / 1000)) : 0;
      setElapsedSeconds(baseActive + openWindow);
    };
    tick();

    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [session, showSummary]);

  useEffect(() => {
    if (restEndsAt === null) {
      setRestSecondsLeft(null);
      return;
    }

    restCompleteFiredRef.current = false;

    function tick() {
      const secondsLeft = Math.max(0, Math.round((restEndsAt! - Date.now()) / 1000));
      setRestSecondsLeft(secondsLeft);

      if (secondsLeft <= 0 && !restCompleteFiredRef.current) {
        // Rest is done: alert, close the timer and bring the set form
        // straight back, instead of sitting on 0:00 until Skip is tapped.
        restCompleteFiredRef.current = true;
        fireRestAlert(currentExerciseRef.current);
        setRestEndsAt(null);
        setRestOver(true);
      }
    }

    tick();
    const interval = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [restEndsAt]);

  useEffect(() => {
    if (showSummary || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;

    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    async function acquire() {
      try {
        sentinel = await navigator.wakeLock.request("screen");
      } catch {
        // Wake lock isn't critical to the workout flow; fail silently.
      }
    }

    acquire();

    function handleVisibilityChange() {
      if (document.visibilityState === "visible" && !cancelled) acquire();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      sentinel?.release().catch(() => {});
    };
  }, [showSummary]);

  if (loading) {
    return (
      <SkeletonRegion label="Loading workout" className="panel">
        <Skeleton className="skeleton-line" style={{ width: "30%", marginBottom: 14 }} />
        <Skeleton className="skeleton-line-lg" style={{ width: "60%", marginBottom: 20 }} />
        <div className="skeleton-stack">
          <Skeleton style={{ height: 56 }} />
          <Skeleton style={{ height: 56 }} />
          <Skeleton style={{ height: 56 }} />
        </div>
      </SkeletonRegion>
    );
  }

  if (loadError) {
    return (
      <div className="panel">
        <InlineError
          message="We couldn't load this workout. Check your connection and try again. Anything you already logged is saved."
          onRetry={retryLoad}
        />
      </div>
    );
  }

  if (notFound || !session || !day) {
    return (
      <div className="panel">
        <h2>Workout not found</h2>
        <p className="muted">This session doesn&apos;t exist or doesn&apos;t belong to you.</p>
      </div>
    );
  }

  if (showSummary) {
    return (
      <WorkoutSummary
        day={session.day}
        durationSeconds={finishResult?.durationSeconds ?? session.duration_seconds}
        sets={sets}
        rpe={session.rpe}
        onRateRPE={updateSessionRPE}
        onDone={onExit}
        onSaveToAccount={onSaveToAccount}
      />
    );
  }

  if (day.exercises.length === 0) {
    return (
      <div className="panel">
        <h2>{day.title || "Rest day"}</h2>
        <p className="muted">There are no exercises on {session.day} in your program. Enjoy the rest.</p>
      </div>
    );
  }

  // The list can get shorter mid-workout (sore areas cleared in another tab,
  // a coach's program arriving), so never point past its end.
  const exerciseIndex = Math.min(pickedIndex, resolvedExercises.length - 1);
  const originalExercise = day.exercises[exerciseIndex];
  const exercise = resolvedExercises[exerciseIndex];
  // Past week 20 the plan shows week 20 again and again. That is not a taper:
  // targets go back to building on last time.
  const planFinished = planIsFinished(programStartDate, todayISO());
  const exerciseSets = sets.filter((s) => s.exercise === exercise);
  const lastTime = previousSets[exercise];
  const cues = cuesFor(originalExercise, teamExercises);
  const prescription = getExerciseTarget(day, session.week, exercise);
  const coachNote = getExerciseNote(day, originalExercise);
  // "5x5 @ 75%": this athlete's own weight, from their best logged set.
  const targetPercent = parseTargetPercent(prescription);
  const exerciseMax = estimatedMax[exercise];
  const percentWeight = targetPercent != null && exerciseMax ? weightForPercent(exerciseMax, targetPercent) : null;
  const adaptNote = day.adaptNotes?.[originalExercise] ?? "";
  const isTimed = measureFor(exercise, teamExercises) === "time";
  // Jumps and bodyweight work log reps (or seconds) only, no weight box (N-01).
  const showWeight = takesWeight(exercise);
  // "Last time → today" (P-04c): earn the reps, then the weight. A coach's "@ 75%" wins.
  const lastSets = lastSessionSets[exercise] ?? [];
  const todayTarget = todaysTarget({
    lastSets,
    prescription,
    takesWeight: showWeight,
    timed: isTimed,
    jump: isJumpExercise(exercise),
    // A lighter week, or the taper of the 20-week plan (a coach's own program has no taper).
    deload: Boolean(trainingProfile.adjust?.deload) || (!teamOverride?.customProgram && !planFinished && session.week >= TAPER_FROM_WEEK),
    holdWeight: isShoulderPrehab(exercise),
    now: new Date()
  });
  const targetNumbers = todayTarget != null && hasNumbers(todayTarget);
  // Earlier sets load a moment after the page: hold the box's place so the form doesn't jump.
  const awaitingTarget =
    !previousLoaded && !isJumpExercise(exercise) && targetPercent == null && parseTargetRange(prescription) != null;
  // A signed-in athlete's first go at a lift that will get targets.
  const firstTime =
    !demo &&
    !onSaveToAccount &&
    previousLoaded &&
    lastSets.length === 0 &&
    !lastTime &&
    !isJumpExercise(exercise) &&
    targetPercent == null &&
    parseTargetRange(prescription) != null;
  const targetFilled =
    todayTarget != null &&
    targetNumbers &&
    (todayTarget.weight == null || weight === String(todayTarget.weight)) &&
    (todayTarget.seconds != null ? seconds === String(todayTarget.seconds) : reps === String(todayTarget.reps));
  const targetSeconds = holdTarget ?? todayTarget?.seconds ?? parseTargetSeconds(prescription) ?? DEFAULT_HOLD_SECONDS;
  currentExerciseRef.current = exercise ?? null;

  function goToExercise(nextIndex: number) {
    touchedRef.current = true;
    setExerciseIndex(Math.max(0, Math.min(resolvedExercises.length - 1, nextIndex)));
    setResumedSetCount(null);
    setWeight("");
    setReps("");
    setSeconds("");
    setHoldTarget(null);
    setRestEndsAt(null);
    setRestOver(false);
    setShowCues(false);
  }

  function fillTarget() {
    if (!todayTarget) return;
    if (todayTarget.weight != null && showWeight) setWeight(String(todayTarget.weight));
    if (todayTarget.seconds != null) setSeconds(String(todayTarget.seconds));
    else if (todayTarget.reps != null) setReps(String(todayTarget.reps));
  }

  function bumpWeight(amount: number) {
    const current = Number(weight) || 0;
    setWeight(String(Math.max(0, current + amount)));
  }

  function bumpReps(amount: number) {
    const current = Number(reps) || 0;
    setReps(String(Math.max(0, current + amount)));
  }

  function bumpSeconds(amount: number) {
    const current = Number(seconds) || 0;
    setSeconds(String(Math.max(0, current + amount)));
  }

  // Numbers a person could really have done; a typo like 10000 would become next time's target.
  const numbersProblem = setNumbersProblem({
    weight: showWeight && weight.trim() !== "" ? Number(weight) : null,
    reps: isTimed || reps.trim() === "" ? null : Number(reps),
    seconds: isTimed && seconds.trim() !== "" ? Number(seconds) : null
  });
  const canLogSet = (isTimed ? seconds.trim() !== "" : reps.trim() !== "") && !numbersProblem && !isLogging;

  async function handleLogSet(event: FormEvent) {
    event.preventDefault();
    if (!canLogSet) return;

    // This tap is the user gesture that lets the end-of-rest beeps play on phones.
    primeRestAlert();
    setRestOver(false);
    touchedRef.current = true;
    setResumedSetCount(null);
    setIsLogging(true);
    try {
      const loggedWeight = !showWeight || weight.trim() === "" ? null : Number(weight);
      const result = isTimed
        ? await logSet(exercise, loggedWeight, null, Math.round(Number(seconds)))
        : await logSet(exercise, loggedWeight, Number(reps));

      if (result?.isNewPR) {
        vibrate([80, 40, 80]);
        setPrSetIds((current) => ({ ...current, [result.set.id]: true }));
      }

      if (result) {
        setRestEndsAt(Date.now() + REST_DURATION * 1000);
      }
    } finally {
      setIsLogging(false);
    }
  }

  async function handleFinish() {
    if (isFinishing) return;

    const loggedCount = sets.length;
    const confirmed = window.confirm(
      loggedCount > 0
        ? `Finish workout? ${loggedCount} set${loggedCount === 1 ? "" : "s"} logged.`
        : "Finish workout? No sets have been logged yet."
    );
    if (!confirmed) return;

    setIsFinishing(true);
    const result = await finishWorkout(resolvedExercises);
    // The layout decides the weekly free limit on the server, so have it look again.
    if (result && !demo && !onSaveToAccount) router.refresh();
    setIsFinishing(false);

    if (result) {
      setFinishResult(result);
      setFinished(true);
    }
  }

  return (
    <div className="workout-mode-shell">
      <div className="panel workout-session-header">
        <div>
          <h2>{day.title}</h2>
          <p className="muted">
            {session.day}, Week {session.week} &middot; Est. {day.minutes} min
          </p>
          {day.notes && <p className="workout-purpose">{day.notes}</p>}
        </div>

        <div className="workout-elapsed">{formatDuration(elapsedSeconds)}</div>
      </div>

      {resumedSetCount != null && (
        <p className="panel workout-resumed" role="status">
          Welcome back. {resumedSetCount} set{resumedSetCount === 1 ? "" : "s"} from earlier{" "}
          {resumedSetCount === 1 ? "is" : "are"} saved. You&apos;re on {exercise}.
        </p>
      )}

      <div className="panel workout-warm-up">
        <button type="button" className="ghost warm-up-toggle" onClick={() => setShowWarmUp((current) => !current)}>
          {showWarmUp ? "Hide warm-up" : "Show warm-up"}
        </button>

        {showWarmUp && (
          <ul className="warm-up-list">
            {STANDARD_WARM_UP.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="exercise-dots">
        {resolvedExercises.map((name, index) => (
          <button
            key={name}
            type="button"
            className={`exercise-dot ${index === exerciseIndex ? "active" : ""} ${
              sets.some((s) => s.exercise === name) ? "done" : ""
            }`}
            onClick={() => goToExercise(index)}
            title={name}
            aria-label={sets.some((s) => s.exercise === name) ? `${name}, logged` : name}
            aria-current={index === exerciseIndex ? "step" : undefined}
          />
        ))}
      </div>

      <div className="panel">
        <h3>{exercise}</h3>
        <p className="muted">Target: {prescription}</p>
        {targetPercent != null && (
          <p className="percent-of-max">
            {percentWeight != null ? (
              <>
                Today: <strong>{percentWeight}</strong>{" "}
                <span className="muted">
                  ({targetPercent}% of your estimated max, {Math.round(exerciseMax)})
                </span>{" "}
                {weight !== String(percentWeight) && (
                  <button type="button" className="ghost" onClick={() => setWeight(String(percentWeight))}>
                    Use {percentWeight}
                  </button>
                )}
              </>
            ) : (
              <span className="muted">
                {targetPercent}% of your max. No max yet: log a heavy set today and next time this fills in.
              </span>
            )}
          </p>
        )}
        {adaptNote && <p className="exercise-adapt-note">{adaptNote}</p>}
        {coachNote && <p className="exercise-coach-note">Coach: {coachNote}</p>}
        {todayTarget ? (
          <div className="today-target" role="group" aria-label="Last time and today's target">
            <div className="today-target-row">
              <div className="today-target-cell">
                <span className="micro">Last time</span>
                <span className="today-target-last">{formatLastTime(lastSets, formatSetValue)}</span>
              </div>
              {targetNumbers && (
                <>
                  <ArrowRight size={18} aria-hidden="true" className="today-target-arrow" />
                  <div className="today-target-cell">
                    <span className="micro micro-gold">Today</span>
                    <strong className="today-target-now">{formatSetValue(todayTarget)}</strong>
                  </div>
                </>
              )}
            </div>
            <p className="today-target-reason">{todayTarget.reason}</p>
            {targetNumbers && !targetFilled && (
              <button type="button" className="ghost today-target-use" onClick={fillTarget}>
                Use {formatSetValue(todayTarget)}
              </button>
            )}
          </div>
        ) : awaitingTarget ? (
          <div className="today-target today-target-loading" aria-hidden="true" />
        ) : firstTime ? (
          // Takes the loading box's place, so the form below doesn't jump.
          <div className="today-target today-target-first">
            <span className="micro">First time</span>
            <p className="today-target-reason">
              Nothing to beat yet. Log your sets today and next time this shows what you did and what to aim for.
            </p>
          </div>
        ) : (
          lastTime && <p className="muted last-time">Last time: {formatSetValue(lastTime)}</p>
        )}
        {/* N-01: jumps log reps here; a measured height or touch goes on the jump tracker (G-04). */}
        {!demo && !onSaveToAccount && isJumpExercise(exercise) && (
          <p className="muted">
            Measured a jump?{" "}
            <Link href="/stats#jumps" target="_blank" className="dashboard-inline-link">
              Log your height or touch
            </Link>
          </p>
        )}

        {cues.length > 0 && (
          <div className="exercise-cues">
            <button type="button" className="ghost cues-toggle" onClick={() => setShowCues((current) => !current)}>
              {showCues ? "Hide coaching cues" : "Show coaching cues"}
            </button>
            {showCues && (
              <ul>
                {cues.map((cue) => (
                  <li key={cue}>{cue}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <DiscomfortSuggestion
          key={originalExercise}
          originalExercise={originalExercise}
          stats={stats}
          onSwap={(chosen) => setSubstitution(originalExercise, chosen)}
        />

        {/* Always mounted so a screen reader announces each newly logged set. */}
        <p className="sr-only" role="status">
          {exerciseSets.length > 0
            ? `${exerciseSets.length} set${exerciseSets.length === 1 ? "" : "s"} logged for ${exercise}`
            : ""}
        </p>

        {exerciseSets.length > 0 && (
          <div className="logged-sets">
            {exerciseSets.map((set) => (
              <div className={`logged-set${prSetIds[set.id] ? " logged-set-pr" : ""}`} key={set.id}>
                <span>
                  Set {set.set_number}: {formatSetValue(set)}
                  {todayTarget && meetsTarget(set, todayTarget) && (
                    <span className="target-hit">
                      <Check size={12} aria-hidden="true" /> Target
                    </span>
                  )}
                  {prSetIds[set.id] && (
                    <span className="pr-badge">
                      <Trophy size={12} /> New PR
                      <Celebrate />
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  className="ghost danger-button"
                  onClick={() => {
                    touchedRef.current = true;
                    deleteSet(set.id);
                  }}
                  aria-label={`Remove set ${set.set_number}`}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}

        {restSecondsLeft !== null ? (
          <RestTimer
            secondsLeft={restSecondsLeft}
            totalSeconds={REST_DURATION}
            onSkip={() => setRestEndsAt(null)}
          />
        ) : (
          <>
          {restOver && <RestOverBanner onDismiss={() => setRestOver(false)} />}
          {isTimed && (
            <HoldTimer
              key={exercise}
              targetSeconds={targetSeconds}
              onTargetChange={setHoldTarget}
              onDone={(held) => setSeconds(String(held))}
            />
          )}
          <form className="log-set-form" onSubmit={handleLogSet}>
            {showWeight && (
              <div className="weight-input-group">
                <input
                  type="number"
                  inputMode="decimal"
                  aria-label="Weight"
                  placeholder={isTimed ? "Weight (optional)" : "Weight"}
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                />
                <div className="input-increments">
                  {WEIGHT_INCREMENTS.map((amount) => (
                    <button
                      type="button"
                      key={amount}
                      className="ghost"
                      onClick={() => bumpWeight(amount)}
                      aria-label={`Add ${amount} to weight`}
                    >
                      +{amount}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {isTimed ? (
            <div className="weight-input-group">
              <input
                type="number"
                inputMode="numeric"
                aria-label="Seconds"
                placeholder="Seconds"
                value={seconds}
                onChange={(e) => setSeconds(e.target.value)}
                required
              />
              <div className="input-increments">
                {SECONDS_INCREMENTS.map((amount) => (
                  <button
                    type="button"
                    key={amount}
                    className="ghost"
                    onClick={() => bumpSeconds(amount)}
                    aria-label={`Add ${amount} seconds`}
                  >
                    +{amount}s
                  </button>
                ))}
              </div>
            </div>
            ) : (
            <div className="weight-input-group">
              <input
                type="number"
                inputMode="decimal"
                aria-label="Reps"
                placeholder="Reps"
                value={reps}
                onChange={(e) => setReps(e.target.value)}
                required
              />
              <div className="input-increments">
                {REPS_INCREMENTS.map((amount) => (
                  <button
                    type="button"
                    key={amount}
                    className="ghost"
                    onClick={() => bumpReps(amount)}
                    aria-label={`Add ${amount} to reps`}
                  >
                    +{amount}
                  </button>
                ))}
              </div>
            </div>
            )}
            {numbersProblem ? (
              <p className="micro set-numbers-problem" role="alert">
                {numbersProblem}
              </p>
            ) : null}
            <button type="submit" disabled={!canLogSet}>
              <CheckCircle2 size={16} /> {isLogging ? "Saving…" : "Log Set"}
            </button>
          </form>
          </>
        )}
      </div>

      <div className="workout-actions">
        <div className="workout-nav-row">
          <button
            className="ghost"
            disabled={exerciseIndex === 0}
            onClick={() => goToExercise(exerciseIndex - 1)}
          >
            <ChevronLeft size={16} /> Previous
          </button>

          <button
            className="ghost"
            disabled={exerciseIndex === resolvedExercises.length - 1}
            onClick={() => goToExercise(exerciseIndex + 1)}
          >
            Next <ChevronRight size={16} />
          </button>
        </div>

        <button className="secondary" onClick={handleFinish} disabled={isFinishing}>
          {isFinishing ? "Finishing…" : "Finish Workout"}
        </button>
      </div>
    </div>
  );
}
