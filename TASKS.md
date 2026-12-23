# Tasks

Refreshed on Sunday 6 December 2026 by the weekly update. Nothing merged
between 29 November and 6 December, and nothing new was built this week:
the only `planned` row that can be built (P-07) is already #146. The launch steps
(database, accounts, dry run) are in
[docs/LAUNCH_CHECKLIST.md](docs/LAUNCH_CHECKLIST.md).

## Merged since 22 November

| PR | What | SQL |
| --- | --- | --- |
| #133, #134, #135 | Phase 1 #4, #2, #1: solo-first onboarding, first workout free, Week 1 preview | No |
| #126 | P-03 onboarding quiz | v66, ran 24 Nov |
| #130 | G-07 challenge weeks in the athlete's time zone | v66, ran 24 Nov |
| #136 | P-06 read-only parent and coach viewer | v67, ran 24 Nov |
| #139, #143 | P-08 badges and retest-day push reminders | v68, **not run yet** (B-11) |
| #140 | B-10 Continue Workout reopens the workout in progress | No |
| #142 | F-46 mobility and high-flyer exercises | No |
| #87 | F-24 add a day from another program | No |
| #83 | F-28 weight targets as a percent of max | No |
| #101 | F-22 a coach's own exercises in the library | v59, **not confirmed** |
| #137, #141, #144, #145 | Docs and housekeeping | No |

## Open pull requests

| PR | What | Needs SQL | Waiting on |
| --- | --- | --- | --- |
| #146 | P-07: public athletic resume, highlight link, Save as PDF | **Yes**, `schema_v69_athletic_resume.sql` | Your review, the SQL, and three questions in the PR |
| #147 (this PR) | Housekeeping: this file and SUGGESTIONS.md (F-22 to Shipped) | No | Your merge |

## Needs you

- [ ] **B-11:** run `schema_v55_*` then `schema_v68_push_retest.sql` in
      production. Phone push reminders fail until then.
- [ ] **F-22 (#101, merged 29 Nov):** confirm `schema_v59_team_exercises.sql`
      has run. Until it does, coaches see a "setup step missing" note and
      can't add their own exercises (nothing breaks).
- [ ] **P-07 (#146):** review, run `schema_v69_athletic_resume.sql`, then
      merge. Open since 29 Nov; CI is green. Answer the privacy-policy, data-export and indexing questions.
- [ ] Mark the P-04 and P-05 parts `planned` (P-04a to P-04d, P-05a to
      P-05c). Once #146 is in, nothing else is `planned`, so next week's
      update builds nothing unless you mark something.
- [ ] Earlier items still open from the launch checklist: email setup
      (Resend, `CRON_SECRET`), `NEXT_PUBLIC_SENTRY_DSN`,
      `NEXT_PUBLIC_ANALYTICS_ENABLED`, the under-13 wording check, and the
      dry run with one coach and three athletes.

## Next up

SUGGESTIONS.md is the backlog. The weekly update builds its top `planned`
rows that have no open PR; the daily bug check fixes at most one bug a day.

| Row | Size | Status | What it needs |
| --- | --- | --- | --- |
| P-04a Season phase changes the plan | M | `new` | You to mark it `planned` |
| P-04b Practice intensity and match-day rules | M | `new` | You to mark it `planned` |
| P-04c Double progression: "last time → today's target" | M | `new` | You to mark it `planned` |

P-04 and P-05 stay `planned` as umbrella rows, but they're size L, so the
update never builds them directly.

## Later

F-17, F-19 and F-23 were moved down on 22 November (#138) and are `new`
at the bottom of the backlog. F-22 and F-24 have since merged. Old PRs
#75 (F-23) and #76 to #78 (F-17) are closed.
