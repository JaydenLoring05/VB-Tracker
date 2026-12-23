"use client";

import { useState } from "react";

import { referralLink } from "@/lib/referral";

export type ReferralShareState = "idle" | "copied" | "failed";

/** Shares a referral link through the phone's share sheet, or copies it where there isn't one (RF-01, RF-03). */
export function useReferralShare(code: string | null, text: string) {
  const [state, setState] = useState<ReferralShareState>("idle");
  const link = code ? referralLink(code) : null;

  async function share() {
    if (!link) return;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Train with me on NextRep", text, url: link });
        return;
      }
      await navigator.clipboard.writeText(link);
      setState("copied");
    } catch (error) {
      // Closing the share sheet isn't a failure.
      setState(error instanceof DOMException && error.name === "AbortError" ? "idle" : "failed");
    }
  }

  return { link, state, share };
}
