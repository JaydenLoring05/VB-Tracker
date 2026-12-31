"use client";

import { useState } from "react";

import { PLAN_OPTIONS } from "@/lib/billing";

/** On a parent's link (P-12): start the athlete's free trial, no account needed. */
export function ParentTrial({ token, name, trialDays }: { token: string; name: string | null; trialDays: number }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/billing/parent-checkout", {
        method: "POST",
        // The page's no-referrer policy would send "Origin: null", which the route refuses.
        referrerPolicy: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token })
      });
      const body = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
      if (body.url) {
        window.location.assign(body.url);
        return;
      }
      setMessage(
        body.error === "no_offer"
          ? "This trial isn't available any more. They may already have a plan."
          : "Something went wrong. Try again."
      );
    } catch {
      setMessage("Couldn't reach the server. Check your connection.");
    }
    setBusy(false);
  }

  return (
    <section className="viewer-trial">
      <h2 className="viewer-heading">Give {name ?? "them"} the full training week</h2>
      <p className="muted">
        The free plan is one workout a week. The full plan is free for {trialDays} days, then{" "}
        {PLAN_OPTIONS.monthly.priceLabel}. Cancel before the trial ends and you pay nothing. To cancel, open Settings in{" "}
        {name ? `${name}'s` : "their"} NextRep account and choose Manage plan.
      </p>
      <button type="button" onClick={start} disabled={busy}>
        {busy ? "Opening checkout…" : `Start their ${trialDays}-day trial`}
      </button>
      {message && (
        <p className="muted" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
