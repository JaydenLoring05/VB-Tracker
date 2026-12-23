"use client";

import { Share2 } from "lucide-react";

import { useReferrals } from "@/hooks/useReferrals";
import { useReferralShare } from "@/hooks/useReferralShare";
import { REFERRAL_TRIAL_BONUS_DAYS, XP_PER_REFERRAL } from "@/lib/referral";

/** Settings card with the athlete's (or coach's) referral code and link (RF-01). */
export function InviteFriends() {
  const { code, signups } = useReferrals();
  const { link, state, share } = useReferralShare(code, `Use my code ${code} for an extra free week.`);
  if (!code) return null;

  return (
    <section className="panel invite-friends">
      <h2>Invite friends</h2>
      <p className="muted">
        Friends who sign up with your code get an extra {REFERRAL_TRIAL_BONUS_DAYS}-day free trial. When the first one
        joins, you get {REFERRAL_TRIAL_BONUS_DAYS} free days on the athlete plan too. Every friend also earns you{" "}
        {XP_PER_REFERRAL} XP, and you get the Recruiter badge.
      </p>
      <p className="invite-code">
        Your code <strong>{code}</strong>
      </p>
      <button type="button" onClick={share}>
        <Share2 size={16} aria-hidden="true" /> Share your link
      </button>
      <p className="muted" role="status">
        {state === "copied" ? "Link copied." : state === "failed" ? `Couldn't share. Your link: ${link}` : ""}
        {signups > 0 && ` ${signups} friend${signups === 1 ? "" : "s"} joined with your code.`}
      </p>
    </section>
  );
}
