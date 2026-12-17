"use client";

import { Copy, ExternalLink, Share2 } from "lucide-react";
import { useState } from "react";

import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { useAthleteResume } from "@/hooks/useAthleteResume";
import { useNavRole } from "@/hooks/useNavRole";
import {
  gradYearRange,
  RESUME_LIMITS,
  RESUME_POSITIONS,
  resumeLink,
  validateResume,
  type ResumeErrors,
  type ResumeForm
} from "@/lib/athleteResume";

/**
 * Settings card (P-07): a one-page recruiting resume the athlete publishes at
 * an unlisted link for college coaches, and can save as a PDF from that page.
 */
export function AthleteResume() {
  const role = useNavRole();
  const resume = useAthleteResume();
  if (!resume.available || !resume.loaded || role === "coach") return null;
  return <ResumeCard {...resume} />;
}

type ResumeCardProps = Omit<ReturnType<typeof useAthleteResume>, "available" | "loaded">;

function ResumeCard({ form: savedForm, token, save, publish, unpublish }: ResumeCardProps) {
  const [form, setForm] = useState<ResumeForm>(savedForm);
  const [errors, setErrors] = useState<ResumeErrors>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);

  const years = gradYearRange();
  const url = token ? resumeLink(token) : null;

  function update<K extends keyof ResumeForm>(key: K, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function handleSave(event: { preventDefault(): void }, andPublish: boolean) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setStatus("");
    const result = validateResume(form);
    if (!result.ok) {
      setErrors(result.errors);
      setError("Fix the highlighted fields, then save again.");
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      if (!(await save(result.row))) {
        setError("Couldn't save your resume right now. Try again.");
        return;
      }
      if (andPublish && !token) {
        await publish();
        setStatus("Resume published. Copy the link below and send it to coaches.");
      } else {
        setStatus(token ? "Saved. Your link shows the changes now." : "Saved.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't publish your resume right now. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setStatus("Link copied.");
    } catch {
      setStatus("Couldn't copy. Press and hold the link to copy it.");
    }
  }

  async function share(link: string) {
    try {
      if (navigator.share) {
        await navigator.share({ title: "My volleyball resume", url: link });
        return;
      }
      await copy(link);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) setStatus("Couldn't open sharing. Copy the link instead.");
    }
  }

  async function handleUnpublish() {
    setConfirmUnpublish(false);
    const ok = await unpublish();
    setStatus(ok ? "Your resume is private again. The old link no longer works." : "Couldn't unpublish right now. Try again.");
  }

  const fieldError = (key: keyof ResumeForm) =>
    errors[key] ? (
      <span id={`resume-${key}-error`} className="feedback-error athlete-resume-hint">
        {errors[key]}
      </span>
    ) : null;

  return (
    <section className="panel athlete-resume" aria-labelledby="athlete-resume-title">
      <h2 id="athlete-resume-title">Recruiting resume</h2>
      <p className="muted">
        A one-page resume for college coaches: your details, highlight video, measurements and best jumps. Publish it to
        get a link, and save it as a PDF from that page. Pain, sleep, weight and notes are never shown.
      </p>

      <form onSubmit={(e) => handleSave(e, !token)} noValidate>
        <label>
          Name on your resume
          <input
            value={form.fullName}
            onChange={(e) => update("fullName", e.target.value)}
            maxLength={RESUME_LIMITS.fullName}
            autoComplete="name"
          />
        </label>
        <div className="athlete-resume-row">
          <label>
            Grad year
            <input
              inputMode="numeric"
              value={form.gradYear}
              onChange={(e) => update("gradYear", e.target.value)}
              maxLength={4}
              placeholder={String(years.min + 7)}
              aria-invalid={Boolean(errors.gradYear)}
              aria-describedby={errors.gradYear ? "resume-gradYear-error" : undefined}
            />
            {fieldError("gradYear")}
          </label>
          <label>
            Position
            <input
              list="athlete-resume-positions"
              value={form.position}
              onChange={(e) => update("position", e.target.value)}
              maxLength={RESUME_LIMITS.position}
            />
            <datalist id="athlete-resume-positions">
              {RESUME_POSITIONS.map((position) => (
                <option key={position} value={position} />
              ))}
            </datalist>
          </label>
        </div>
        <div className="athlete-resume-row">
          <label>
            Club team
            <input value={form.club} onChange={(e) => update("club", e.target.value)} maxLength={RESUME_LIMITS.club} />
          </label>
          <label>
            High school
            <input
              value={form.school}
              onChange={(e) => update("school", e.target.value)}
              maxLength={RESUME_LIMITS.school}
            />
          </label>
        </div>
        <label>
          Highlight video link
          <input
            type="url"
            inputMode="url"
            value={form.highlightUrl}
            onChange={(e) => update("highlightUrl", e.target.value)}
            maxLength={RESUME_LIMITS.highlightUrl}
            placeholder="https://youtu.be/…"
            autoComplete="off"
            aria-invalid={Boolean(errors.highlightUrl)}
            aria-describedby={errors.highlightUrl ? "resume-highlightUrl-error" : "resume-highlight-hint"}
          />
          {fieldError("highlightUrl") ?? (
            <span id="resume-highlight-hint" className="muted athlete-resume-hint">
              YouTube, Hudl, Vimeo or any public link.
            </span>
          )}
        </label>
        <label>
          Contact email for coaches (optional)
          <input
            type="email"
            inputMode="email"
            value={form.contactEmail}
            onChange={(e) => update("contactEmail", e.target.value)}
            maxLength={RESUME_LIMITS.contactEmail}
            autoComplete="email"
            aria-invalid={Boolean(errors.contactEmail)}
            aria-describedby={errors.contactEmail ? "resume-contactEmail-error" : "resume-email-hint"}
          />
          {fieldError("contactEmail") ?? (
            <span id="resume-email-hint" className="muted athlete-resume-hint">
              Anyone with your link can see it. A parent&apos;s or club director&apos;s email works too.
            </span>
          )}
        </label>
        <label>
          A short note to coaches (optional)
          <textarea
            value={form.bio}
            onChange={(e) => update("bio", e.target.value)}
            maxLength={RESUME_LIMITS.bio}
            rows={3}
            aria-describedby="resume-bio-count"
          />
          <span id="resume-bio-count" className="muted athlete-resume-hint">
            {form.bio.length} / {RESUME_LIMITS.bio}
          </span>
        </label>
        <p className="muted athlete-resume-hint">
          Height, reach and block touch come from your performance profile on Stats; best jumps come from your logged
          jumps.
        </p>
        <button type="submit" disabled={busy}>
          {busy ? "Saving..." : token ? "Save changes" : "Save and publish"}
        </button>
        {!token && (
          <button type="button" className="ghost" disabled={busy} onClick={(e) => handleSave(e, false)}>
            Save without publishing
          </button>
        )}
        {error && (
          <p className="feedback-error" role="alert">
            {error}
          </p>
        )}
      </form>

      {url && (
        <div className="athlete-resume-link" role="group" aria-label="Your resume link">
          <p>
            <strong>Your resume is public.</strong> Anyone with this link can see it. It isn&apos;t listed on Google.
          </p>
          <input readOnly value={url} aria-label="Resume link" onFocus={(e) => e.currentTarget.select()} />
          <div className="share-training-actions">
            <a className="button-link" href={url} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={16} aria-hidden="true" /> Open and save as PDF
            </a>
            <button type="button" onClick={() => share(url)}>
              <Share2 size={16} aria-hidden="true" /> Share
            </button>
            <button type="button" className="ghost" onClick={() => copy(url)}>
              <Copy size={16} aria-hidden="true" /> Copy
            </button>
          </div>
          <button type="button" className="ghost" onClick={() => setConfirmUnpublish(true)}>
            Unpublish
          </button>
        </div>
      )}

      <p className="muted" role="status">
        {status}
      </p>

      {confirmUnpublish && (
        <ConfirmModal
          title="Unpublish your resume?"
          message="The link stops working right away, including for coaches you already sent it to. Publishing again makes a new link."
          confirmLabel="Unpublish"
          danger
          onConfirm={handleUnpublish}
          onCancel={() => setConfirmUnpublish(false)}
        />
      )}
    </section>
  );
}
