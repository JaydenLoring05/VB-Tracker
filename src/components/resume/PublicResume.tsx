"use client";

import { Printer, Video } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { Brand } from "@/components/shared/Brand";
import {
  formatHeight,
  formatInches,
  highlightSite,
  parsePublicResume,
  parseResumeToken,
  resumeSubtitle,
  type PublicResume
} from "@/lib/athleteResume";
import { createClient } from "@/lib/supabase/client";

type Measurement = { label: string; value: string; detail?: string };

type State = { kind: "loading" } | { kind: "invalid" } | { kind: "error" } | { kind: "ready"; resume: PublicResume };

/**
 * The public recruiting resume (P-07). No sign-in. "Save as PDF" opens the
 * browser's print dialog; the print styles turn the page into one clean sheet.
 */
export function PublicResumePage({ token }: { token: string | null }) {
  const valid = parseResumeToken(token);
  const supabase = useMemo(() => createClient(), []);
  const [state, setState] = useState<State>(valid ? { kind: "loading" } : { kind: "invalid" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    supabase.rpc("resume_public", { p_token: valid }).then(({ data, error }) => {
      if (cancelled) return;
      if (error) {
        console.error("resume failed", error.message);
        setState({ kind: "error" });
        return;
      }
      const resume = parsePublicResume(data);
      setState(resume ? { kind: "ready", resume } : { kind: "invalid" });
    });
    return () => {
      cancelled = true;
    };
  }, [supabase, valid, attempt]);

  return (
    <main id="main-content" tabIndex={-1} className="auth-shell resume-shell">
      <div className="panel auth-card viewer-card resume-card" aria-live="polite" aria-busy={state.kind === "loading"}>
        <div className="auth-brand resume-brand">
          <Brand />
        </div>

        {state.kind === "loading" && <p className="muted">Loading resume…</p>}

        {state.kind === "invalid" && (
          <>
            <h1>This resume isn&apos;t available</h1>
            <p className="muted">
              The athlete may have made it private, or the link was copied incompletely. Ask them for the current link.
            </p>
          </>
        )}

        {state.kind === "error" && (
          <>
            <h1>Couldn&apos;t load this right now</h1>
            <p className="muted">Check your connection and try again.</p>
            <button
              type="button"
              className="viewer-retry"
              onClick={() => {
                setState({ kind: "loading" });
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </button>
          </>
        )}

        {state.kind === "ready" && <ResumeBody resume={state.resume} />}
      </div>
    </main>
  );
}

function ResumeBody({ resume }: { resume: PublicResume }) {
  const subtitle = resumeSubtitle(resume);
  const site = resume.highlightUrl ? highlightSite(resume.highlightUrl) : null;
  const teams = [
    resume.club ? { label: "Club", value: resume.club } : null,
    resume.school ? { label: "High school", value: resume.school } : null
  ].filter((row): row is { label: string; value: string } => row !== null);

  // Heights and touches in feet and inches, the way coaches measure them, with the inches underneath.
  const touch = (label: string, value: number | null): Measurement | null =>
    value ? { label, value: formatHeight(value), detail: formatInches(value) } : null;
  const numbers = [
    resume.heightIn ? { label: "Height", value: formatHeight(resume.heightIn) } : null,
    touch("Standing reach", resume.standingReachIn),
    touch("Approach touch", resume.bestApproach),
    touch("Block touch", resume.blockTouchIn),
    resume.bestVertical ? { label: "Vertical jump", value: formatInches(resume.bestVertical) } : null
  ].filter((row): row is Measurement => row !== null);

  return (
    <article className="resume">
      <header className="resume-header">
        <h1>{resume.fullName ?? "Volleyball resume"}</h1>
        {subtitle && <p className="resume-subtitle">{subtitle}</p>}
      </header>

      {teams.length > 0 && (
        <dl className="resume-teams">
          {teams.map((row) => (
            <div key={row.label}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {resume.highlightUrl && (
        <section className="resume-section" aria-labelledby="resume-highlights">
          <h2 id="resume-highlights" className="viewer-heading">
            Highlights
          </h2>
          <a className="button-link resume-video" href={resume.highlightUrl} target="_blank" rel="noopener noreferrer nofollow">
            <Video size={16} aria-hidden="true" /> Watch highlights{site ? ` on ${site}` : ""}
          </a>
          {/* Printed on the PDF, where the button can't be clicked. */}
          <p className="resume-print-url">{resume.highlightUrl}</p>
        </section>
      )}

      <section className="resume-section" aria-labelledby="resume-numbers">
        <h2 id="resume-numbers" className="viewer-heading">
          Measurements
        </h2>
        {numbers.length === 0 ? (
          <p className="muted">No measurements logged yet.</p>
        ) : (
          <dl className="viewer-stats resume-stats">
            {numbers.map((row) => (
              <div key={row.label}>
                <dt>{row.label}</dt>
                <dd>
                  {row.value}
                  {row.detail && <span className="resume-detail">{row.detail}</span>}
                </dd>
              </div>
            ))}
          </dl>
        )}
        <p className="muted resume-note">Self-reported by the athlete and logged in NextRep.</p>
      </section>

      {resume.bio && (
        <section className="resume-section" aria-labelledby="resume-about">
          <h2 id="resume-about" className="viewer-heading">
            About
          </h2>
          <p className="resume-bio">{resume.bio}</p>
        </section>
      )}

      {resume.contactEmail && (
        <section className="resume-section" aria-labelledby="resume-contact">
          <h2 id="resume-contact" className="viewer-heading">
            Contact
          </h2>
          <p>
            <a href={`mailto:${resume.contactEmail}`}>{resume.contactEmail}</a>
          </p>
        </section>
      )}

      <div className="resume-actions">
        <button type="button" onClick={() => window.print()}>
          <Printer size={16} aria-hidden="true" /> Save as PDF
        </button>
      </div>

      <p className="muted viewer-footer resume-footer">
        {resume.updatedAt
          ? `Updated ${new Date(resume.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}. `
          : ""}
        Made with <Link href="/">NextRep</Link>.
      </p>
    </article>
  );
}
