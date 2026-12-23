"use client";

import { useEffect, useState } from "react";

/**
 * For an athlete on a plan: once a friend has joined with their code, adds
 * their free week and says so (RF-04). Rendered only while they have a plan.
 */
export function InviteWeekClaimer({ userId }: { userId: string }) {
  const [nextChargeAt, setNextChargeAt] = useState<string | null>(null);

  useEffect(() => {
    const doneKey = `nextrep-invite-week-${userId}`;
    const markDone = () => {
      try {
        window.localStorage.setItem(doneKey, "1");
      } catch {
        // Storage blocked: the server still gives the week only once.
      }
    };
    try {
      if (window.localStorage.getItem(doneKey)) return;
    } catch {
      // Ask the server.
    }
    fetch("/api/billing/invite-week", { method: "POST" })
      .then((response) => response.json())
      .then((body: { result?: string; nextChargeAt?: string }) => {
        if (body.result === "added" || body.result === "used") markDone();
        if (body.result === "added" && body.nextChargeAt) setNextChargeAt(body.nextChargeAt);
      })
      .catch(() => {
        // Offline or a server error: try again on the next visit.
      });
  }, [userId]);

  if (!nextChargeAt) return null;
  return (
    <p className="panel" role="status">
      A friend joined with your link, so you got a free week. Your next charge is now{" "}
      {new Date(nextChargeAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}.
    </p>
  );
}
