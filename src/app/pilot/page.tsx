import type { Metadata } from "next";
import { Check } from "lucide-react";
import Link from "next/link";

import { LandingHeader } from "@/components/landing/LandingHeader";
import { PilotForm } from "@/components/pilot/PilotForm";
import { pageMetadata } from "@/lib/site";

import "@/styles/landing.css";
import "@/styles/pilot.css";

export const metadata: Metadata = pageMetadata({
  title: "Apply for the Founding Team Pilot",
  description:
    "Apply to use NextRep free for 30 days with your volleyball team. No credit card, personal onboarding, and direct support from the founder.",
  path: "/pilot",
  shareTitle: "Apply for the NextRep Founding Team Pilot",
  shareDescription:
    "Use NextRep free for 30 days with your volleyball team. Three founding programs, personal onboarding, no credit card."
});

const POINTS = [
  "30 days free, no credit card required",
  "Jayden sets up your team with you, personally",
  "Early access to new features, in exchange for honest feedback",
  "Athletes join with a team code and never pay"
];

export default function PilotPage() {
  return (
    <div className="pilot-page">
      <LandingHeader />

      <main id="main-content" tabIndex={-1} className="pilot-main">
        <div className="pilot-intro">
          <h1>Try NextRep free with your team for 30 days</h1>
          <p className="pilot-lead muted">
            We are choosing 3 volleyball programs as founding teams. Tell us a little about yours
            and we will reply by email.
          </p>
          <p className="muted">
            Rather start now? <Link href="/login?mode=sign-up">Create your team yourself</Link> and invite your
            athletes in a minute.
          </p>
        </div>

        <PilotForm />

        <aside className="pilot-aside" aria-labelledby="pilot-includes">
          <h2 id="pilot-includes">What founding teams get</h2>
          <ul className="pilot-points">
            {POINTS.map((point) => (
              <li key={point}>
                <Check size={18} aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
          <p className="pilot-login-note muted">
            Already have a NextRep account? <Link href="/login">Log in</Link>
          </p>
        </aside>
      </main>

      <footer className="pilot-footer">
        <Link href="/">Home</Link>
        <Link href="/privacy">Privacy Policy</Link>
        <Link href="/terms">Terms of Service</Link>
      </footer>
    </div>
  );
}
