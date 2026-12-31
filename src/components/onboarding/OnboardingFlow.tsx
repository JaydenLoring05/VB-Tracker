"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";

import { useTrackerContext } from "@/context/TrackerContext";
import { WORKOUT_CTA_HREF } from "@/lib/dashboardCta";
import { requestStartToday } from "@/lib/startToday";
import { clearTryWorkout, readTryWorkout } from "@/lib/tryWorkoutStorage";
import { needsSetup, SETUP_PENDING_KEY } from "@/lib/accountSetup";
import { GuardianFields } from "@/components/guardian/GuardianFields";
import {
  EMPTY_GUARDIAN_ANSWER,
  fieldsFromSignupMetadata,
  SIGNUP_AGE_KEY,
  validateGuardianAnswer,
  type GuardianAnswer,
  type GuardianFields as AgeFields
} from "@/lib/guardian";
import { Week1Card } from "@/components/onboarding/Week1Card";
import { week1Preview } from "@/lib/week1Preview";
import { SPORTS, Sport, positionLabel } from "@/lib/athleteSignup";
import {
  levelForYearsLifting,
  onboardingSteps,
  OnboardingStep,
  weeklyWithPracticeDays,
  YEARS_LIFTING,
  YearsLifting
} from "@/lib/onboardingQuiz";
import { useProfile } from "@/hooks/useProfile";
import { useTrainingProfile } from "@/hooks/useTrainingProfile";
import type { TrainingProfile } from "@/lib/trainingProfile";
import { useTeam } from "@/hooks/useTeam";
import { pendingInviteFrom, PENDING_INVITE_KEY } from "@/lib/invite";
import { startingProgramKeyForPosition } from "@/lib/positionProgram";
import { INJURY_AREAS, InjuryArea, WEEKDAYS, Weekday } from "@/lib/trainingProfile";
import { createClient } from "@/lib/supabase/client";

type Role = "coach" | "athlete";

const POSITIONS = ["Outside Hitter", "Middle Blocker", "Opposite", "Setter", "Libero/DS"];

export function OnboardingFlow() {
  const router = useRouter();
  const { updateProfile } = useProfile();
  const { setStartingProgram, reloadData, workoutDates } = useTrackerContext();
  const { createTeam, joinTeam, error: teamError } = useTeam();
  const { profile: savedTrainingProfile, setProfile: setTrainingProfile } = useTrainingProfile();

  const [step, setStep] = useState<OnboardingStep>("role");
  const [role, setRole] = useState<Role | null>(null);

  const [teamName, setTeamName] = useState("");
  const [guardian, setGuardian] = useState<GuardianAnswer>(EMPTY_GUARDIAN_ANSWER);
  // Age and parent consent given on the sign-up screen (N-03). Null means
  // onboarding asks: Google sign-in from the sign-in screen, or older accounts.
  const [signupAge, setSignupAge] = useState<AgeFields | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [sport, setSport] = useState<Sport>("volleyball");
  const [position, setPosition] = useState<string | null>(null);
  const [otherPosition, setOtherPosition] = useState("");
  // Only what changes the plan is asked (S-01). Nothing is picked for the athlete: a default
  // position or level is easy to tap past, and it decides the whole plan.
  const [soreAreas, setSoreAreas] = useState<InjuryArea[]>([]);
  const [yearsLifting, setYearsLifting] = useState<YearsLifting | null>(null);
  const [practiceDays, setPracticeDays] = useState<Weekday[]>([]);
  const [previewProfile, setPreviewProfile] = useState<TrainingProfile | null>(null);
  const [inviteCode, setInviteCode] = useState("");
  const [joinedTeam, setJoinedTeam] = useState(false);
  // From an invite link (/join/<code>): this browser's saved code, else the
  // one stored on the account at sign-up.
  const [pendingInvite, setPendingInvite] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);

  // Did workout 1 on /try before signing up (B-20): start from the answers given there.
  const [tried, setTried] = useState<"finished" | "open" | null>(null);
  useEffect(() => {
    const workout = readTryWorkout();
    if (!workout?.saveRequested) return;
    setPosition(workout.answers.position);
    setYearsLifting(workout.answers.yearsLifting);
    setSoreAreas(workout.answers.injuries);
    if (workout.sets.length > 0) setTried(workout.session.ended_at ? "finished" : "open");
  }, []);

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(PENDING_INVITE_KEY);
    } catch {
      // Storage blocked; the account copy below still works.
    }
    let storedAge: unknown = null;
    try {
      storedAge = JSON.parse(window.localStorage.getItem(SIGNUP_AGE_KEY) ?? "null");
    } catch {
      // Nothing usable stored.
    }
    createClient()
      .auth.getUser()
      .then(({ data }) => {
        const invite = pendingInviteFrom(stored, data.user?.user_metadata);
        setPendingInvite(invite);
        if (invite) {
          // An invite link is for athletes, so don't ask which they are. "Back" still does.
          setInviteCode(invite);
          setRole("athlete");
          setStep((current) => (current === "role" ? "details" : current));
        }
        setSignupAge(fieldsFromSignupMetadata(data.user?.user_metadata) ?? fieldsFromSignupMetadata(storedAge));
      });
  }, []);

  async function clearPendingInvite() {
    setPendingInvite(null);
    try {
      window.localStorage.removeItem(PENDING_INVITE_KEY);
    } catch {
      // Nothing to clear.
    }
    await createClient().auth.updateUser({ data: { pending_invite: null } });
  }

  // Setup is finished: the next sign-in goes to the dashboard, not back here.
  useEffect(() => {
    if (step !== "done") return;
    // Setup has used the answers from /try. One that hasn't saved yet stays for TryWorkoutSaver.
    if (readTryWorkout()?.saved) clearTryWorkout();
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      if (needsSetup(data.user?.user_metadata)) {
        void supabase.auth.updateUser({ data: { [SETUP_PENDING_KEY]: null } });
      }
    });
  }, [step]);

  // Each step replaces the last one in place, so move focus to the new step's heading:
  // keyboard and screen reader users would otherwise be left on a control that vanished.
  const flowRef = useRef<HTMLDivElement>(null);
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const heading = flowRef.current?.querySelector<HTMLElement>("h2");
    heading?.setAttribute("tabindex", "-1");
    heading?.focus();
  }, [step]);

  function selectRole(next: Role) {
    setRole(next);
    setFormError(null);
    setStep(next === "coach" ? "team" : "details");
  }

  async function handleAthleteSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;

    // Athletes who didn't give their age at sign-up answer it here; under 13
    // needs a parent's consent before going on (N-03).
    const age = signupAge ? ({ ok: true, fields: signupAge } as const) : validateGuardianAnswer(guardian);
    if (!age.ok) {
      setFormError(age.error);
      return;
    }
    if (sport === "volleyball" && !position) {
      setFormError("Pick your position.");
      return;
    }
    if (!yearsLifting) {
      setFormError("Pick how long you've been lifting.");
      return;
    }
    setFormError(null);
    setSaving(true);

    const answers: TrainingProfile = {
      level: levelForYearsLifting(yearsLifting),
      injuries: soreAreas,
      ageGroup: age.fields.age_group ?? null,
      weekly: weeklyWithPracticeDays(savedTrainingProfile.weekly ?? {}, practiceDays)
    };
    setPreviewProfile(answers);
    setTrainingProfile(answers);
    // Never blank: Today reads a blank position as "setup not finished".
    const sportName = SPORTS.find((option) => option.value === sport)?.label ?? null;
    await updateProfile({ position: positionLabel(sport, position ?? "", otherPosition) ?? sportName });
    // The plan is assigned from the answers: a volleyball position gets its
    // starting program, every other sport the all-round plan. Saved
    // separately so a missing column can't block the answers above. A coach
    // program still replaces it.
    await setStartingProgram(sport === "volleyball" ? startingProgramKeyForPosition(position) : null);
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      // Separate write: before schema_v61 these columns don't exist, and
      // that mustn't block onboarding. The athlete is asked again on Today.
      const { error } = await supabase
        .from("profiles")
        .upsert({ user_id: data.user.id, sport, ...age.fields }, { onConflict: "user_id" });
      if (error) console.error("Failed to save age and sport", error);
      else {
        try {
          window.localStorage.removeItem(SIGNUP_AGE_KEY);
        } catch {
          // Nothing to clear.
        }
      }
      // Separate write too: before schema_v66 this column doesn't exist.
      const { error: quizError } = await supabase
        .from("profiles")
        .upsert({ user_id: data.user.id, years_lifting: yearsLifting }, { onConflict: "user_id" });
      if (quizError) console.error("Failed to save quiz answers", quizError);
    }

    if (inviteCode.trim()) {
      const joined = await joinTeam(inviteCode.trim());
      if (!joined) {
        // useTeam's message shows next to the code. Everything else is saved.
        setSaving(false);
        return;
      }
      setJoinedTeam(true);
      if (pendingInvite) await clearPendingInvite();
      // The coach's program replaces the starting one, so read the plan again
      // before the athlete can start workout 1 from it.
      reloadData();
    }

    setSaving(false);
    setStep("done");
  }

  async function handleCoachSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    const ok = await createTeam(teamName.trim());
    setSaving(false);
    if (ok) setStep("done");
  }

  function toggleSoreArea(area: InjuryArea) {
    setSoreAreas((current) => (current.includes(area) ? current.filter((item) => item !== area) : [...current, area]));
  }

  function togglePracticeDay(day: Weekday) {
    setPracticeDays((current) => (current.includes(day) ? current.filter((item) => item !== day) : [...current, day]));
  }

  const steps = onboardingSteps(role);

  function finish() {
    router.push(role === "coach" ? "/coach" : "/dashboard");
  }

  // Straight into the workout: today's, or their first one if the plan rests
  // today (B-19). /workout picks which, once the plan has loaded.
  function startFirstWorkout() {
    requestStartToday();
    router.push(WORKOUT_CTA_HREF);
  }
  const offersWorkout = role === "athlete" && workoutDates.length === 0;

  return (
    <div className="panel onboarding-flow" ref={flowRef}>
      <p className="muted onboarding-step-indicator">
        {role ? `Step ${steps.indexOf(step) + 1} of ${steps.length}` : "Step 1"}
      </p>

      {step === "role" && (
        <div className="onboarding-step">
          <h2>Welcome! Are you a coach or an athlete?</h2>
          <div className="onboarding-role-choice">
            <button type="button" onClick={() => selectRole("coach")}>
              I&apos;m a Coach
            </button>
            <button type="button" onClick={() => selectRole("athlete")}>
              I&apos;m an Athlete
            </button>
          </div>
          <p className="muted onboarding-parent-note">
            Parent? Choose &quot;I&apos;m an Athlete&quot; and answer for your player.
          </p>
        </div>
      )}

      {step === "team" && role === "coach" && (
        <form className="onboarding-step onboarding-form" onSubmit={handleCoachSubmit}>
          <h2>Name your team</h2>
          <label>
            Team name
            <input
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="ex: Varsity Girls"
              required
            />
          </label>
          {teamError && (
            <p className="guardian-error" role="alert">
              {teamError}
            </p>
          )}
          <div className="onboarding-actions">
            <button type="button" className="ghost" onClick={() => setStep("role")} disabled={saving}>
              Back
            </button>
            <button type="submit" disabled={!teamName.trim() || saving}>
              {saving ? "Creating..." : "Create Team"}
            </button>
          </div>
        </form>
      )}

      {step === "details" && role === "athlete" && (
        <form className="onboarding-step onboarding-form" onSubmit={handleAthleteSubmit}>
          <h2>Build your plan</h2>

          {!signupAge && <GuardianFields value={guardian} onChange={setGuardian} idPrefix="onboarding-guardian" />}

          {sport === "volleyball" && (
            <fieldset className="onboarding-quiz">
              <legend>Your position</legend>
              <div className="filter-row">
                {POSITIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    className={position === option ? "" : "ghost"}
                    aria-pressed={position === option}
                    onClick={() => setPosition(option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          <details className="onboarding-extra">
            <summary>Play another sport?</summary>
            <label>
              Sport
              <select value={sport} onChange={(e) => setSport(e.target.value as Sport)}>
                {SPORTS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            {sport !== "volleyball" && (
              <label>
                Position (optional)
                <input
                  value={otherPosition}
                  onChange={(e) => setOtherPosition(e.target.value)}
                  placeholder="ex: Point guard, Sprinter"
                  maxLength={40}
                />
              </label>
            )}
          </details>

          <fieldset className="onboarding-quiz">
            <legend>How long have you been lifting?</legend>
            <div className="filter-row">
              {YEARS_LIFTING.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={yearsLifting === option.value ? "" : "ghost"}
                  aria-pressed={yearsLifting === option.value}
                  onClick={() => setYearsLifting(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="onboarding-quiz">
            <legend>Practice days (optional)</legend>
            <div className="filter-row">
              {WEEKDAYS.map((day) => (
                <button
                  key={day}
                  type="button"
                  className={practiceDays.includes(day) ? "" : "ghost"}
                  aria-pressed={practiceDays.includes(day)}
                  aria-label={day}
                  onClick={() => togglePracticeDay(day)}
                >
                  {day.slice(0, 3)}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="onboarding-quiz">
            <legend>Anything sore? (optional)</legend>
            <div className="filter-row">
              {INJURY_AREAS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={soreAreas.includes(option.value) ? "" : "ghost"}
                  aria-pressed={soreAreas.includes(option.value)}
                  onClick={() => toggleSoreArea(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>

          <details className="onboarding-extra" open={Boolean(pendingInvite) || Boolean(teamError) || undefined}>
            <summary>Have a team code? (optional)</summary>
            <label>
              Code from your coach
              <input
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="Team code"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                maxLength={6}
              />
            </label>
            {teamError && (
              <p className="guardian-error" role="alert">
                {teamError} Fix the code, or clear it to train on your own.
              </p>
            )}
          </details>

          {formError && (
            <p className="guardian-error" role="alert">
              {formError}
            </p>
          )}

          <div className="onboarding-actions">
            <button type="button" className="ghost" onClick={() => setStep("role")} disabled={saving}>
              Back
            </button>
            <button type="submit" disabled={saving}>
              {saving ? "Building..." : "Build my plan"}
            </button>
          </div>
        </form>
      )}

      {step === "done" && (
        <div className="onboarding-step">
          <h2>You&apos;re all set!</h2>
          <p className="muted">
            {role === "coach"
              ? "Your team is ready. Share your invite code with athletes from the coach dashboard."
              : joinedTeam
                ? "You're on the roster and your plan is ready."
                : "Your plan is ready."}
          </p>
          {role === "athlete" && (
            <p className="muted">No gym, or can&apos;t do an exercise? Tap Swap on it in Plan.</p>
          )}
          {tried === "finished" && workoutDates.length > 0 && <p>Workout 1 is saved to your account.</p>}
          <div className="onboarding-finish">
            {offersWorkout && (
              <button type="button" className="onboarding-start" onClick={startFirstWorkout}>
                {tried === "open" ? "Continue workout 1" : "Start workout 1"}
              </button>
            )}
            <button type="button" className={offersWorkout ? "ghost" : undefined} onClick={finish}>
              Go to {role === "coach" ? "Coach Dashboard" : "Dashboard"}
            </button>
          </div>
          {role === "athlete" && previewProfile && (
            <Week1Card
              preview={week1Preview({
                sport,
                position: position ?? "",
                positionLabel: positionLabel(sport, position ?? "", otherPosition) ?? "Athlete",
                profile: previewProfile
              })}
            />
          )}
        </div>
      )}
    </div>
  );
}
