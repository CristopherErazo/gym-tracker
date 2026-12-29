# Road to v1.0: plan and handoff

Status 2026-12-29: **notes from the test week built in v1.1.0, except the simpler Today screen, which waits for the user's choice of mock-up (`NOTES-HANDOFF.md`).** Steps 1 (v0.6.0), 2 (v0.7.0), 3 (v0.8.0), 4 (v0.9.0, v0.10.0) and 5 (v0.11.0) built. Step 6 (execution figures): first 6 in v0.12.0, the rest postponed by the user (`STEP6-HANDOFF.md`). Step 7 built: v1.0.0, being tested for a week. Next: the user's notes from that week (`FEEDBACK.md`), then automatic backup.
The user's personal routine analysis (with their data) is NOT in this public repo: they keep it as
`gym-tracker-v1-review.md` and will attach it, plus their latest backup JSON, when continuing.

## What the user wants (summary of their request)
- Much better visuals: a body map with targeted muscles per exercise, and exercise execution shown on a generic avatar (no photos).
- **Sessions and cycles**: a cycle = an ordered set of sessions covering the full body, *not tied to weekdays*.
  The app tracks what's done or missing in the current cycle, what's next, and how long it will take.
- **Suggestions** of sessions/cycles per goal (posture, muscle gain, fat loss, general fitness), customisable and
  limited to the gym's equipment. Framed as an **optimisation problem** over muscle coverage per cycle.
- **On-the-fly re-planning**: a swap mid-cycle shows the coverage change visually and proposes the *minimal* set of changes.
- **Session styles**: short, normal or long; supersets; whatever a short session drops is pushed to later sessions.
- **Progression engine** in code (no LLM): next cycle = this cycle + weight/reps suggestions; optional "last set to failure".
- New icon options; a review of which features were used and which weren't.
- Everything optional: the user must be able to keep using the app exactly as today.

## Proposed design (agreed direction, details pending decisions below)
- **Three layers**: Log (today's app, unchanged) → Plan (stored sessions/cycles the user accepts) → Coach
  (coverage, optimiser, re-plan, progression). Coach output is always calculated, never stored (data rule 1).
- **Muscle list v2**: about 20 regions matching the body-highlighter SVG; the current 13 groups stay as parents.
  Additive fields only.
- **Exercise knowledge** per exercise:
  - muscle weights: 1.0 primary / 0.5 secondary / 0.25 stabiliser (fractional set counting)
  - movement pattern, compound/isolation, unilateral, equipment
  - typical time per set
  - base weight (bar or machine, for "per side" loading)
- **Plans store**:
  - a cycle = sessions; a session = items {exerciseId, sets, repMin, repMax, rirTarget, supersetGroup}
  - workouts get optional `planId`/`sessionId`
- **Optimiser** (greedy + local search, in the browser, deterministic, with reasons). Minimise:
  - squared shortfall below each muscle's target range
  - overshoot penalty
  - redundancy within a session (cosine similarity of muscle vectors)
  - time over budget
  - number of changes vs the current plan

  Constraints: equipment, recovery spacing, per-session muscle cap (~8–10 sets).
- **Supersets** only between exercises with no shared muscles (dot product of muscle vectors ≈ 0).
- **Time estimates** from the user's own history: median ~2.6 min per set and ~4–5 min between exercises.
- **Progression**:
  - double progression: all sets at the top of the rep range with RIR ≥ 1 → add one weight step
  - estimated 1RM via Epley `w × (1 + reps/30)`; an AMRAP set calibrates it
  - stall for 3 cycles → suggest a variation or deload
- **New logging**: RIR chips 0/1/2/3+ (replace the unused 6–10 "How hard?"), "to failure" toggle, optional
  readiness (sleep/energy/soreness), pain tag on the body map, monthly posture check (wall test) and waist.
- **Visuals**:
  - body-highlighter SVG vendored into `vendor/` (check the fork's licence; fallback is react-native-body-highlighter, MIT)
  - **own** simple side-view figure animated from joint-angle keyframes for execution (free-exercise-db images are photos, rejected)
  - charts: estimated 1RM, sets per muscle per cycle, body weight with a 7-day average
- **Icon**: 6 options were drawn (0 current, 1 cycle ring, 2 progress line, 3 body map, 4 checklist, 5 "GT" monogram);
  the user picked "D": progress ring + dumbbell on a night background.

## Build order (one PR each; the app stays fully usable after each)
1. ✅ **v0.6.0** Foundations: muscle regions, exercise knowledge, on-phone tag review for the user's own exercises,
   reps left, "to failure", bar/machine weight. Details in `DECISIONS.md`.
2. ✅ **v0.7.0** Visuals: body map (Today, exercises, form, tag review, finish summary, past workouts), new icon, progress ring.
3. ✅ **v0.8.0** Plans + cycle tracker: sessions and cycles, next up, what's missing, time estimates, "This cycle" on the muscle map.
4. Optimiser, in two pull requests:
   - ✅ **v0.9.0 (4a)** Goals, targets per muscle, suggestions with reasons, adjusting the rest of a cycle.
   - ✅ **v0.10.0 (4b)** Shorter or longer today, supersets.
5. ✅ **v0.11.0** Progression: weight and reps filled in with a reason, own weight step, help when there is no progress.
6. Execution figures (~30 exercises the user does first). First 6 in **v0.12.0**, the rest postponed by the user (2026-12-29).
7. ✅ **v1.0.0** Insights: charts (History → Progress, Body), readiness, pain notes, posture check.

Later: automatic backup to the user's Google Drive (VISION.md, phase 4; needs a script in their own account), weekly summary, lighter-week suggestions,
spreadsheet (CSV) import, so a friend can bring their Excel history (one row per set:
date, exercise, weight_kg, reps, warmup, optional unit/seconds/muscle/note). Postponed by the user.

## Decisions (answered 2026-12-28, see `DECISIONS.md`)
Each muscle ~2× per cycle · posture + glutes first, muscle gain second · 4–5 days a week, short session ≈ 75 min,
extended ≈ 105 min · simple figure first · order 1 → 7 · icon: ring + dumbbell.

## Notes for the next steps
- A personal starting cycle is handed over as a backup file with only a `plans` record, never committed.
- `plan.cycles` keeps every cycle's start, so cycles can be compared. `rirTarget` is not stored on items yet. `rir` 3 means "3 or more". `toFailure` implies 0 left even when `rir` is missing. Old sets may have `rpe` (10 − rpe ≈ reps left).
