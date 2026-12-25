"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";

import { GuardianFields } from "@/components/guardian/GuardianFields";
import { Brand } from "@/components/shared/Brand";
import { PasswordField } from "@/components/shared/PasswordField";
import { needsSetup, saveNameFromAccount, SETUP_PENDING_KEY } from "@/lib/accountSetup";
import { authErrorMessage } from "@/lib/authErrors";
import { suggestEmailFix } from "@/lib/emailTypo";
import { normalizeInviteCode, PENDING_INVITE_KEY } from "@/lib/invite";
import { googleOAuthRedirectTo, isGoogleSignInEnabled } from "@/lib/googleAuth";
import {
  EMPTY_GUARDIAN_ANSWER,
  SIGNUP_AGE_KEY,
  signupAgeMetadata,
  validateGuardianAnswer,
  type GuardianAnswer
} from "@/lib/guardian";
import { MIN_PASSWORD_LENGTH, newPasswordProblem, passwordMatchState } from "@/lib/passwordForm";
import { normalizeReferralCode, REFERRAL_KEY } from "@/lib/referral";
import { parseSignupSource, SIGNUP_SOURCE_KEY } from "@/lib/signupSource";
import { createClient } from "@/lib/supabase/client";
import { readTryWorkout, requestTryWorkoutSave } from "@/lib/tryWorkoutStorage";

import "@/styles/auth.css";
import "@/styles/guardian.css";

type Mode = "sign-in" | "sign-up" | "forgot-password";

// An invite code saved by /join/<code> before the athlete signed in or up.
function pendingInvite(): string | null {
  try {
    return normalizeInviteCode(window.localStorage.getItem(PENDING_INVITE_KEY));
  } catch {
    return null;
  }
}

// Inlined at build time. Off until the Google Cloud and Supabase dashboard setup is done.
const GOOGLE_SIGN_IN = isGoogleSignInEnabled(process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED);
type ResendState = "idle" | "sending" | "sent" | "error";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  // Only after they leave the field, so nothing pops up mid-typing.
  const [emailLeft, setEmailLeft] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  // Sign-up only: age, and a parent's consent under 13, before the account exists (N-03).
  const [ageAnswer, setAgeAnswer] = useState<GuardianAnswer>(EMPTY_GUARDIAN_ANSWER);
  // Sign-up only: the new password is too short or the two copies differ. Kept apart from
  // `error` so focus goes to the password fields, not back to the email.
  const [passwordProblem, setPasswordProblem] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [resendState, setResendState] = useState<ResendState>("idle");
  const [resetSent, setResetSent] = useState(false);
  // A workout done on /try that isn't on an account yet (B-20).
  const [workoutToSave, setWorkoutToSave] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  // A form-level error (wrong password, unknown email, missing email) is announced by
  // its role="alert"; moving focus to the first field puts the fix under the cursor.
  useEffect(() => {
    if (error) emailRef.current?.focus();
  }, [error]);

  useEffect(() => {
    const tried = readTryWorkout();
    setWorkoutToSave(tried !== null && !tried.saved && tried.sets.length > 0);

    const params = new URLSearchParams(window.location.search);

    const authError = params.get("authError");
    if (authError) {
      setError(authError);
      setNeedsConfirmation(true);
    }

    if (params.get("mode") === "sign-up") {
      setMode("sign-up");
    }

    if (authError || params.has("mode")) {
      window.history.replaceState(null, "", "/login");
    }
  }, []);

  function switchMode(next: Mode) {
    setMode(next);
    setConfirmPassword("");
    setPasswordProblem("");
  }

  async function handleResend() {
    if (!email.trim()) {
      setError("Enter your email above first, then resend the confirmation link.");
      return;
    }

    setResendState("sending");
    const supabase = createClient();
    const { error: resendError } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` }
    });

    if (resendError) {
      setResendState("error");
      setError(authErrorMessage(resendError));
      return;
    }

    setResendState("sent");
    setError("");
    setMessage("Confirmation email sent. Check your inbox.");
  }

  async function handleForgotPassword() {
    if (!email.trim()) {
      setError("Enter your email above first.");
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback`
    });
    setLoading(false);

    if (resetError) {
      setError(authErrorMessage(resetError));
      return;
    }

    setError("");
    setResetSent(true);
    setMessage("Check your email for a password reset link.");
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    setPasswordProblem("");
    setNeedsConfirmation(false);
    setResendState("idle");

    const ageResult = mode === "sign-up" ? validateGuardianAnswer(ageAnswer) : null;
    if (ageResult && !ageResult.ok) {
      setError(ageResult.error);
      return;
    }

    if (mode === "sign-up") {
      const problem = newPasswordProblem(password, confirmPassword);
      if (problem) {
        setPasswordProblem(problem);
        confirmRef.current?.focus();
        return;
      }
    }

    setLoading(true);

    const supabase = createClient();

    if (mode === "sign-in") {
      const { data: signedIn, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      setLoading(false);

      if (signInError) {
        setError(authErrorMessage(signInError));
        return;
      }

      // Confirmed by email but never set up: build the plan first. Onboarding
      // also joins the team from a pending invite.
      if (needsSetup(signedIn.user?.user_metadata)) {
        await saveNameFromAccount(supabase, signedIn.user);
        router.push("/onboarding");
        router.refresh();
        return;
      }

      // Came from an invite link: finish joining with one tap.
      const invite = pendingInvite();
      router.push(invite ? `/join/${invite}` : "/dashboard");
      router.refresh();
      return;
    }

    // Also store a pending invite on the account, so it survives a
    // confirmation email that opens in a different browser.
    const invite = pendingInvite();
    const ageMetadata = ageResult?.ok ? signupAgeMetadata(ageResult.fields) : {};
    let referral: string | null = null;
    let source: string | null = null;
    try {
      referral = normalizeReferralCode(window.localStorage.getItem(REFERRAL_KEY));
      source = parseSignupSource(window.localStorage.getItem(SIGNUP_SOURCE_KEY));
    } catch {
      // Storage blocked: sign up without a referral or a source.
    }
    // Nothing extra is kept about a child under 13 (AD-01).
    if (ageResult?.ok && ageResult.fields.under_13) source = null;
    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: {
          // Kept on the account: with email confirmation on there is no
          // session yet, so the profile can't be saved until later.
          full_name: name.trim(),
          [SETUP_PENDING_KEY]: true,
          ...ageMetadata,
          ...(invite ? { pending_invite: invite } : {}),
          ...(referral ? { pending_referral: referral } : {}),
          ...(source ? { signup_source: source } : {})
        }
      }
    });

    setLoading(false);

    if (signUpError) {
      setError(authErrorMessage(signUpError));
      return;
    }

    // A new account made in this browser keeps the workout done before it.
    requestTryWorkoutSave();

    if (data.session && data.user) {
      const trimmedName = name.trim();
      if (trimmedName) {
        await supabase
          .from("profiles")
          .upsert({ user_id: data.user.id, display_name: trimmedName }, { onConflict: "user_id" });
      }

      router.push("/onboarding");
      router.refresh();
      return;
    }

    setMessage("Check your email to confirm your account, then sign in.");
    setNeedsConfirmation(true);
    switchMode("sign-in");
  }


  async function handleGoogleSignIn() {
    setError("");
    // Creating an account with Google asks the same age question first, and
    // keeps the answer in this browser for onboarding to save (N-03).
    if (mode === "sign-up") {
      const ageResult = validateGuardianAnswer(ageAnswer);
      if (!ageResult.ok) {
        setError(ageResult.error);
        return;
      }
      try {
        window.localStorage.setItem(SIGNUP_AGE_KEY, JSON.stringify(signupAgeMetadata(ageResult.fields)));
      } catch {
        // Storage blocked: onboarding asks the age again.
      }
      requestTryWorkoutSave();
    }
    setLoading(true);
    const supabase = createClient();

    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: googleOAuthRedirectTo(window.location.origin) }
    });

    // On success the browser is already navigating to Google.
    if (oauthError) {
      setError(authErrorMessage(oauthError));
      setLoading(false);
    }
  }
  const matchState = passwordMatchState(password, confirmPassword);
  const emailFix = mode === "sign-up" && emailLeft ? suggestEmailFix(email) : null;

  return (
    <main id="main-content" tabIndex={-1} className="auth-shell">
      <Link href={workoutToSave ? "/try" : "/"} className="auth-back-link">
        <span aria-hidden="true">←</span> {workoutToSave ? "Back to your workout" : "Back to NextRep"}
      </Link>

      <div className="panel auth-card">
        <div className="auth-brand">
          <Brand />
        </div>
        <h1>{mode === "sign-in" ? "Welcome back" : workoutToSave ? "Save your workout" : "Create your account"}</h1>
        <p className="muted">
          {mode === "sign-in"
            ? "NextRep: Athlete Operating System"
            : workoutToSave
              ? "Make a free account and it's saved to it. No card needed."
              : "Your first workout is free. No card needed."}
        </p>

        <form className="auth-form" onSubmit={handleSubmit} aria-busy={loading}>
          {mode === "sign-up" && (
            <div className="auth-field">
              <label htmlFor="auth-name">Name</label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                autoCapitalize="words"
              />
            </div>
          )}

          {mode === "sign-up" && <GuardianFields value={ageAnswer} onChange={setAgeAnswer} idPrefix="signup" />}

          <div className="auth-field">
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              ref={emailRef}
              type="email"
              inputMode="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setEmailLeft(false);
              }}
              onBlur={() => setEmailLeft(true)}
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "auth-error" : emailFix ? "auth-email-fix" : undefined}
            />
            {/* Always in the page on sign-up, so screen readers hear it change. */}
            {mode === "sign-up" && (
              <div id="auth-email-fix" role="status">
                {emailFix && (
                  <button type="button" className="auth-resend" onClick={() => setEmail(emailFix)}>
                    Did you mean {emailFix}?
                  </button>
                )}
              </div>
            )}
          </div>

          <PasswordField
            id="auth-password"
            label="Password"
            value={password}
            onChange={(value) => {
              setPassword(value);
              setPasswordProblem("");
            }}
            autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
            invalid={Boolean(error)}
            describedBy={error ? "auth-error" : mode === "sign-up" ? "auth-password-hint" : undefined}
          >
            {mode === "sign-up" && !error && (
              <p className="auth-hint" id="auth-password-hint">
                At least {MIN_PASSWORD_LENGTH} characters.
              </p>
            )}
          </PasswordField>

          {mode === "sign-up" && (
            <PasswordField
              id="auth-confirm-password"
              label="Confirm password"
              value={confirmPassword}
              onChange={(value) => {
                setConfirmPassword(value);
                setPasswordProblem("");
              }}
              autoComplete="new-password"
              inputRef={confirmRef}
              invalid={Boolean(passwordProblem) || matchState === "mismatch"}
              describedBy="auth-confirm-status"
            >
              {/* One element for every state, so screen readers hear each change. */}
              <p
                id="auth-confirm-status"
                className={
                  passwordProblem || matchState === "mismatch"
                    ? "auth-error"
                    : matchState === "match"
                      ? "auth-hint auth-hint-ok"
                      : "auth-hint"
                }
                role={passwordProblem ? "alert" : "status"}
              >
                {passwordProblem ||
                  (matchState === "match"
                    ? "Passwords match."
                    : matchState === "mismatch"
                      ? "Passwords don't match yet."
                      : "Type it again so a typo can't lock you out.")}
              </p>
            </PasswordField>
          )}

          {error && (
            <p className="auth-error" id="auth-error" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="auth-success" role="status">
              {message}
            </p>
          )}

          {needsConfirmation && (
            <button
              type="button"
              className="auth-resend"
              onClick={handleResend}
              disabled={resendState === "sending"}
            >
              {resendState === "sending" ? "Resending…" : "Resend confirmation email"}
            </button>
          )}

          <button type="submit" disabled={loading}>
            {loading
              ? "Please wait..."
              : mode === "sign-in"
                ? "Sign In"
                : "Sign Up"}
          </button>
        </form>

        {GOOGLE_SIGN_IN && mode !== "forgot-password" && (
          <>
            <div className="auth-divider">
              <span>or</span>
            </div>
            <button type="button" className="auth-google-button" onClick={handleGoogleSignIn} disabled={loading}>
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.9c1.7-1.57 2.7-3.87 2.7-6.62Z"
                />
                <path
                  fill="#34A853"
                  d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.26c-.8.54-1.83.86-3.06.86-2.35 0-4.34-1.59-5.05-3.72H.94v2.33A9 9 0 0 0 9 18Z"
                />
                <path
                  fill="#FBBC05"
                  d="M3.95 10.7A5.4 5.4 0 0 1 3.67 9c0-.59.1-1.17.28-1.7V4.97H.94A9 9 0 0 0 0 9c0 1.45.35 2.83.94 4.03l3.01-2.33Z"
                />
                <path
                  fill="#EA4335"
                  d="M9 3.58c1.32 0 2.51.46 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .94 4.97l3.01 2.33C4.66 5.17 6.65 3.58 9 3.58Z"
                />
              </svg>
              Continue with Google
            </button>
            {mode === "sign-in" && (
              <p className="muted auth-google-legal">
                New to NextRep? Continuing with Google creates an account and means you agree to our{" "}
                <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>.
              </p>
            )}
          </>
        )}

        {mode !== "sign-in" && (
          <div className="auth-legal">
            <p className="muted">
              By creating an account you agree to our{" "}
              <Link href="/terms">Terms of Service</Link> and{" "}
              <Link href="/privacy">Privacy Policy</Link>.
            </p>
            <p className="muted">
              NextRep doesn&apos;t diagnose injuries or provide medical advice. Always
              consult a medical professional for pain or injury concerns. Athletes under 13
              need a parent or guardian&apos;s consent to sign up.
            </p>
          </div>
        )}

        <div className="auth-switch">
          {mode === "sign-in" ? (
            <span>
              Need an account?{" "}
              <button type="button" onClick={() => switchMode("sign-up")}>
                Sign up
              </button>
            </span>
          ) : null}
          {mode === "sign-in" && !resetSent && (
            <button type="button" className="auth-resend" onClick={handleForgotPassword} disabled={loading}>
              Forgot password?
            </button>
          )}
          {mode !== "sign-in" && (
            <span>
              Already have an account?{" "}
              <button type="button" onClick={() => switchMode("sign-in")}>
                Sign in
              </button>
            </span>
          )}
        </div>
      </div>
    </main>
  );
}
