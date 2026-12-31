import type { Metadata } from "next";

import { Brand } from "@/components/shared/Brand";
import { TrainingViewer } from "@/components/viewer/TrainingViewer";
import { loadParentTrialOffer } from "@/lib/parentTrial";

import "@/styles/auth.css";
import "@/styles/viewer.css";

// The link's token is the only key to this page, so it must never leak to
// another site through the Referer header or end up in a search index.
export const metadata: Metadata = {
  title: "Training summary",
  robots: { index: false, follow: false },
  referrer: "no-referrer"
};

export default async function ViewerPage({ searchParams }: { searchParams: Promise<{ t?: string; trial?: string }> }) {
  const { t, trial } = await searchParams;
  // Back from Stripe Checkout (P-12). The address has no token, so Stripe never sees one.
  if (!t && (trial === "started" || trial === "closed")) return <TrialReturn started={trial === "started"} />;
  const offer = await loadParentTrialOffer(t);
  return <TrainingViewer token={t ?? null} trialDays={offer?.trialDays ?? null} />;
}

function TrialReturn({ started }: { started: boolean }) {
  return (
    <main id="main-content" tabIndex={-1} className="auth-shell">
      <div className="panel auth-card viewer-card">
        <div className="auth-brand">
          <Brand />
        </div>
        <h1>{started ? "Thank you. The trial is set up" : "No trial started"}</h1>
        <p className="muted">
          {started
            ? "Their full training week opens in the app within a minute. To cancel, open Settings in their NextRep account and choose Manage plan."
            : "You weren't charged. To go back to their progress, open the link they sent you again."}
        </p>
      </div>
    </main>
  );
}
