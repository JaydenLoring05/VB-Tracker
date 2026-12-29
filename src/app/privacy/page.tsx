import type { Metadata } from "next";

import { LandingHeader } from "@/components/landing/LandingHeader";
import { CONTACT_EMAIL } from "@/lib/contact";
import { pageMetadata } from "@/lib/site";

import "@/styles/landing.css";
import "@/styles/legal.css";

export const metadata: Metadata = pageMetadata({
  title: "Privacy Policy",
  description:
    "What NextRep collects, who can see athlete and coach data, and how to download or delete your data. Written in plain language.",
  path: "/privacy"
});

export default function PrivacyPage() {
  return (
    <div className="legal-page">
      <LandingHeader />

      <main id="main-content" tabIndex={-1} className="legal-content">
        <h1>Privacy Policy</h1>
        <p className="muted">Last updated December 23, 2026.</p>

        <p>
          NextRep is a training and recovery tracker for volleyball teams. This page explains
          what we collect, who can see it, and how to get it deleted, in plain language,
          because you shouldn&apos;t need a lawyer to understand it.
        </p>

        <div className="legal-summary">
          <h2>The short version</h2>
          <ul>
            <li>You own the data you log. You can always see all of it.</li>
            <li>
              Your coach can see your check-ins, stats, and training progress, but only if you
              joined their team, and only in read-only form.
            </li>
            <li>
              Teammates and other teams cannot see your data. The one exception is a recruiting
              resume, if you choose to publish one.
            </li>
            <li>We don&apos;t sell your data or use it for advertising.</li>
            <li>
              You can download all of your data, or delete your account and your data, yourself from{" "}
              <strong>Settings</strong> in the app. You can also email{" "}
              <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> and we will do it for you.
            </li>
          </ul>
        </div>

        <h2>What we collect</h2>
        <ul>
          <li>
            <strong>Account:</strong> your email address, your name, and your password. Sign-in is
            handled by our database provider, which stores a hashed password. We never see or
            store it in readable form.
          </li>
          <li>
            <strong>Team:</strong> the team you create or join, your role (coach or athlete), and
            the team code used to join.
          </li>
          <li>
            <strong>Athlete profile:</strong> details you choose to enter, such as position,
            height, standing reach, approach and block touch, body weight, competitive level, and
            training goals.
          </li>
          <li>
            <strong>Training logs:</strong> workouts, sets, reps, weights, exercise notes,
            personal records, and calendar entries.
          </li>
          <li>
            <strong>Daily check-ins (health-related):</strong> sleep, energy, soreness, stress, and
            motivation ratings, plus pain ratings for the knee, shoulder, lower back, and ankle.
            This is wellness information about you, so we treat it as sensitive.
          </li>
          <li>
            <strong>Recruiting resume (optional):</strong> the name, grad year, position, club,
            school, highlight video link, contact email and short note you type into it.
          </li>
          <li>
            <strong>Activity:</strong> when you were last active in the app.
          </li>
          <li>
            <strong>How you found us:</strong> if you came from one of our ads or posts and are 13 or
            older, the name of that ad or post (for example &ldquo;tiktok&rdquo;), saved with your
            account so we know which ones work. We don&apos;t send it to the ad company.
          </li>
          <li>
            <strong>Pilot applications:</strong> if a coach applies for the founding team pilot, we
            store the name, email, team or club name, level, roster size, current tracking method,
            and any notes they type into the form. We use these only to reply to the application.
          </li>
        </ul>

        <h2>Cookies and tracking</h2>
        <p>
          We use cookies only to keep you signed in, and your browser stores which of your teams
          you last had open and which of our ads or posts brought you here. If you
          try a workout before signing up, it stays in your browser too: we only get it if you make an
          account or log in to save it. We do not run advertising trackers or third-party analytics.
        </p>

        <h2>Who can see your data</h2>
        <ul>
          <li>
            <strong>You</strong> can see everything you&apos;ve logged.
          </li>
          <li>
            <strong>Your coach</strong>, if you joined their team, can view (read-only) your daily
            check-ins and stats history, workout completion, personal records, calendar entries,
            performance profile, and when you were last active. They cannot see your personal
            exercise notes or set-by-set entries, and they cannot edit or delete anything you
            logged. A coach only ever sees athletes on their own roster.
          </li>
          <li>
            <strong>Teammates and other teams</strong> cannot see your check-ins, stats, or logs.
          </li>
          <li>
            <strong>Anyone with your resume link</strong>, if you publish a recruiting resume, can
            see what you typed into it plus your height, standing reach, block touch and best jumps.
            It never shows pain, sleep, soreness, body weight or your workout notes. We ask search
            engines not to list it, athletes under 13 can&apos;t publish one, and you can unpublish it
            in <strong>Settings</strong> at any time, which stops the link working.
          </li>
          <li>
            <strong>The people who run NextRep</strong> can technically access the database in
            order to run and support the service. We only do so for that purpose.
          </li>
          <li>
            <strong>Service providers.</strong> NextRep runs on Supabase (database and sign-in),
            Vercel (hosting) and Resend (sends our account emails, like a password reset, and the email
            that tells us a coach applied for the pilot). If you pay for a plan, Stripe handles the
            payment, and we never see or store your card number. They process data on our behalf to keep the service running. If we
            turn them on, we also use Sentry to see app crashes and errors (error details only, with
            check-in and health values removed before they&apos;re sent) and Vercel Analytics to count
            page views (cookieless, without query strings, invite codes or record IDs).
          </li>
          <li>We don&apos;t sell your data, and apart from the cases above we don&apos;t share it with anyone else.</li>
        </ul>

        <h2>Leaving a team, and deleting your data</h2>
        <ul>
          <li>
            <strong>Leave a team:</strong> an athlete can leave a team at any time, and that coach
            stops seeing your data straight away. A coach can also remove an athlete from their
            roster.
          </li>
          <li>
            <strong>Download your data:</strong> in the app, open <strong>Settings</strong> and
            choose <strong>Download my data</strong>. You get one JSON file with your profile,
            check-ins, workouts and sets, PRs, calendar, exercise swaps, team memberships, your
            recruiting resume, and film tags about your plays.
          </li>
          <li>
            <strong>Delete your account:</strong> in the app, open <strong>Settings</strong>, type
            the confirmation phrase, and choose <strong>Delete my account</strong>. Your account and
            the training, check-in, and profile data linked to it are deleted straight away and
            can&apos;t be recovered. If you coach a team, the team and its rosters, programs,
            calendar and film are deleted too; your athletes keep their own accounts and data. If
            you can&apos;t sign in, email{" "}
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> from the address on your account
            and we will do it for you.
          </li>
          <li>
            <strong>Pilot applications:</strong> ask at the same address and we will delete your
            application.
          </li>
          <li>
            <strong>Parents and guardians</strong> can make the same request for an athlete under
            18.
          </li>
        </ul>

        <h2>How we protect it</h2>
        <p>
          Every table in the database has access rules that limit each account to its own data
          plus the coach view described above. No system is perfectly secure, so please use a
          strong, unique password and don&apos;t share your login or your team code outside your
          roster.
        </p>

        <h2>Health disclaimer</h2>
        <p>
          NextRep is a training-and-recovery tracking tool. It does not diagnose injuries,
          provide medical advice, or replace a doctor, athletic trainer, or physical therapist.
          If you&apos;re dealing with pain or a possible injury, talk to a medical professional.
          Don&apos;t rely on this app for that decision.
        </p>

        <h2>Age and athletes under 13</h2>
        <p>
          When someone signs up, we ask their age. We don&apos;t ask for a date of birth and we
          don&apos;t store the exact age: we keep only an age group (under 14, 14 to 17, or 18 and
          older), which the plan uses to pick age-appropriate exercises, and whether the athlete is
          under 13.
        </p>
        <p>
          Athletes under 13 can&apos;t create an account until a parent or guardian gives their
          email and confirms that they agree to the athlete using NextRep and to this Privacy
          Policy.
        </p>
        <ul>
          <li>
            We store the parent or guardian&apos;s email and when they agreed on the athlete&apos;s
            profile.
          </li>
          <li>
            If the athlete is on a team, their coach can see whether consent has been given and the
            parent or guardian&apos;s email so they can reach them. Nobody else can.
          </li>
          <li>
            We don&apos;t send marketing to the parent or guardian, and we don&apos;t use their email for
            anything else. A parent or guardian can ask us to see, correct, or delete the
            athlete&apos;s data at the contact address below.
          </li>
          <li>
            Athletes who joined before we asked their age will be asked the next time they open the
            app. Until they answer, their coach sees &quot;Age or parent consent missing&quot; next to
            their name.
          </li>
        </ul>
        <p>
          Coaches who invite young athletes are still responsible for having any permission their
          school or club requires.
        </p>

        <h2>Changes</h2>
        <p>
          If we change what we collect or who can see it, we&apos;ll update this page and the
          date at the top.
        </p>

        <h2>Questions</h2>
        <p>
          Reach out any time at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </main>
    </div>
  );
}
