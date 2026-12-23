"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { AthletePlan } from "@/components/settings/AthletePlan";
import { isTrainingPage, paywallMessage } from "@/lib/access";
import type { BillingStatus } from "@/lib/billing";

import "@/styles/settings.css";

/**
 * Shows the plan picker in place of the training pages once a free athlete
 * has used this week's workout (P-09). The layout works out `nextFreeAt` on
 * the server; null means nothing is locked.
 */
export function AccessGate({
  nextFreeAt,
  status,
  children
}: {
  nextFreeAt: string | null;
  status: BillingStatus | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  // Formatted after mount: the server doesn't know the athlete's time zone.
  const [opensOn, setOpensOn] = useState<string | null>(null);
  useEffect(() => {
    setOpensOn(
      nextFreeAt
        ? new Date(nextFreeAt).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })
        : null
    );
  }, [nextFreeAt]);

  if (!nextFreeAt || !isTrainingPage(pathname)) return <>{children}</>;

  return (
    <div className="paywall">
      <p className="micro micro-gold">This week&apos;s free workout is done</p>
      <h1>{status === "past_due" ? "Update your card" : "Train your full week"}</h1>
      <p className="muted paywall-lead">{paywallMessage(status)}</p>
      {opensOn && (
        <p>
          Your next free workout opens <strong>{opensOn}</strong>.
        </p>
      )}
      <AthletePlan />
    </div>
  );
}
