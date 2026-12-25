"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import { Brand } from "@/components/shared/Brand";
import { WorkoutModeView } from "@/components/workout/ActiveWorkoutView";
import { useTrainingProfile } from "@/hooks/useTrainingProfile";
import { useTryWorkoutSession } from "@/hooks/useTryWorkoutSession";
import { YEARS_LIFTING, type YearsLifting } from "@/lib/onboardingQuiz";
import { todayName } from "@/lib/storage";
import { AGE_GROUPS, INJURY_AREAS, type AgeGroup, type InjuryArea } from "@/lib/trainingProfile";
import { newTryWorkout, TRY_POSITIONS, tryTrainingProfile, tryWorkoutDay, type TryAnswers, type TryWorkout } from "@/lib/tryWorkout";
import { clearTryWorkout, newId, readTryWorkout, requestTryWorkoutSave, writeTryWorkout } from "@/lib/tryWorkoutStorage";

import { TryTrackerProvider } from "./TryTrackerProvider";

const SIGN_UP = "/login?mode=sign-up";

/** /try: three questions, then the visitor's real workout 1, before any account (B-20). */
export function TryWorkoutFlow() {
  // The browser's copy is only readable after mount.
  const [ready, setReady] = useState(false);
  const [workout, setWorkout] = useState<TryWorkout | null>(null);

  useEffect(() => {
    const stored = readTryWorkout();
    // One that is already on an account belongs to that athlete; this visitor starts fresh.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- see above
    setWorkout(stored?.saved ? null : stored);
    setReady(true);
  }, []);

  function start(answers: TryAnswers) {
    const day = tryWorkoutDay(answers, todayName());
    if (!day) return;
    const next = newTryWorkout(answers, day.day, newId());
    writeTryWorkout(next);
    setWorkout(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function startOver() {
    if (!window.confirm("Start over? This workout will be deleted.")) return;
    clearTryWorkout();
    setWorkout(null);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  return (
    <div className="try-page">
      <header className="try-header">
        <Link href="/" aria-label="NextRep home">
          <Brand />
        </Link>
        <Link href="/login">Log in</Link>
      </header>
      <main id="main-content" tabIndex={-1} className="try-main">
        {!ready ? (
          <p className="muted" role="status">
            Loading…
          </p>
        ) : workout ? (
          <TryTrackerProvider key={workout.session.id} position={workout.answers.position}>
            <TryWorkoutScreen initial={workout} onStartOver={startOver} />
          </TryTrackerProvider>
        ) : (
          <TryQuestions onStart={start} />
        )}
      </main>
    </div>
  );
}

function TryWorkoutScreen({ initial, onStartOver }: { initial: TryWorkout; onStartOver: () => void }) {
  const router = useRouter();
  const controller = useTryWorkoutSession(initial);
  const { setProfile } = useTrainingProfile();
  const { answers, session, sets } = controller.workout;

  // Workout Mode reads level, age and sore spots from this browser's training profile.
  useEffect(() => {
    setProfile(tryTrainingProfile(answers));
  }, [answers, setProfile]);

  function save() {
    requestTryWorkoutSave();
    router.push(SIGN_UP);
  }

  return (
    <>
      {!session.ended_at && (
        <div className="try-save-line">
          <p className="muted" role="status">
            {sets.length > 0 ? "Only on this device until you save it." : "Workout 1. Log your first set below."}
          </p>
          {sets.length > 0 && (
            <button type="button" className="ghost" onClick={save}>
              Save it
            </button>
          )}
        </div>
      )}
      <WorkoutModeView controller={controller} onSaveToAccount={save} />
      {session.ended_at && (
        <button type="button" className="ghost try-start-over" onClick={onStartOver}>
          Start over
        </button>
      )}
    </>
  );
}

function TryQuestions({ onStart }: { onStart: (answers: TryAnswers) => void }) {
  const [position, setPosition] = useState<string | null>(null);
  const [ageGroup, setAgeGroup] = useState<AgeGroup | null>(null);
  const [yearsLifting, setYearsLifting] = useState<YearsLifting | null>(null);
  const [injuries, setInjuries] = useState<InjuryArea[]>([]);
  const [problem, setProblem] = useState("");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!position || !ageGroup || !yearsLifting) {
      setProblem("Pick your position, age and lifting experience first.");
      return;
    }
    onStart({ position, ageGroup, yearsLifting, injuries });
  }

  function toggleInjury(area: InjuryArea) {
    setInjuries((current) => (current.includes(area) ? current.filter((item) => item !== area) : [...current, area]));
  }

  return (
    <form className="panel onboarding-form try-questions" onSubmit={handleSubmit}>
      <div>
        <h1>Start workout 1</h1>
        <p className="muted">Three quick picks and you&apos;re training. No account, no card.</p>
      </div>

      <Choices
        legend="Your position"
        options={TRY_POSITIONS.map((value) => ({ value, label: value }))}
        isPicked={(value) => position === value}
        onPick={setPosition}
      />
      <Choices legend="Your age" options={AGE_GROUPS} isPicked={(value) => ageGroup === value} onPick={setAgeGroup} />
      <Choices
        legend="How long have you been lifting?"
        options={YEARS_LIFTING}
        isPicked={(value) => yearsLifting === value}
        onPick={setYearsLifting}
      />
      <Choices
        legend="Anything sore? (optional)"
        options={INJURY_AREAS}
        isPicked={(value) => injuries.includes(value)}
        onPick={toggleInjury}
      />

      {problem && (
        <p className="guardian-error" role="alert">
          {problem}
        </p>
      )}
      <button type="submit" className="onboarding-start">
        Start workout 1
      </button>
      <p className="muted try-safety">
        Stop if something hurts. NextRep doesn&apos;t give medical advice. Under 13? Train with a parent or guardian.
      </p>
    </form>
  );
}

function Choices<Value extends string>({
  legend,
  options,
  isPicked,
  onPick
}: {
  legend: string;
  options: readonly { value: Value; label: string }[];
  isPicked: (value: Value) => boolean;
  onPick: (value: Value) => void;
}) {
  return (
    <fieldset className="onboarding-quiz">
      <legend>{legend}</legend>
      <div className="filter-row">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className={isPicked(option.value) ? "" : "ghost"}
            aria-pressed={isPicked(option.value)}
            onClick={() => onPick(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
