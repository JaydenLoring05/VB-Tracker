"use client";

import { Share2 } from "lucide-react";

import { useDemo } from "@/context/DemoContext";
import { useIsFirstWorkout } from "@/hooks/useIsFirstWorkout";
import { useReferrals } from "@/hooks/useReferrals";
import { useReferralShare } from "@/hooks/useReferralShare";
import { REFERRAL_TRIAL_BONUS_DAYS } from "@/lib/referral";

/**
 * On the summary of an athlete's first finished workout: their invite link, to
 * send to a teammate (RF-03). Hidden on every later workout; the same link
 * stays in Settings.
 */
export function InviteTeammate() {
  const first = useIsFirstWorkout();
  const { code } = useReferrals();
  const demo = useDemo();
  const { link, state, share } = useReferralShare(
    code,
    "I just did my first NextRep volleyball workout. Train with me: this link adds a free week to your trial."
  );
  if (!first || !code) return null;

  return (
    <section className="workout-invite" aria-labelledby="workout-invite-heading">
      <h3 id="workout-invite-heading">First one done. Who&apos;s training with you?</h3>
      <p className="muted">
        Send this to your setter, or whoever you play with. When the first one joins, you each get{" "}
        {REFERRAL_TRIAL_BONUS_DAYS} extra free days on the athlete plan.
      </p>
      <button type="button" onClick={() => (demo ? demo.requestSignup("Inviting a teammate") : share())}>
        <Share2 size={16} aria-hidden="true" /> Invite a teammate
      </button>
      <p className="muted" role="status">
        {state === "copied" ? "Link copied." : state === "failed" ? `Couldn't share. Your link: ${link}` : ""}
      </p>
    </section>
  );
}
