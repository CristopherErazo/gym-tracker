# Step 5 handoff (progression), 2026-12-29

State: v0.10.0 (step 4) is merged and live. **No step 5 code exists yet**, only this design. Delete this file when step 5 is done.

## Read only what you need (keeps the context small)
`CLAUDE.md`, this file, then `js/logic/plans.js`, `js/logic/units.js`, `js/logic/effort.js`, `js/logic/stats.js` (`previousSets`, `prefill`).
In `js/ui/workout.js` (1000+ lines) use grep and read only `draftFor`, `lastTimeBox`, `planText`, `renderFocus`, `onFocusClick` and `logSet`.
Skip `VISION.md` and old sections of `DECISIONS.md`.

## User's answers (record them in DECISIONS.md)
- **How it shows**: weight and reps are already filled in, with the reason in one line (e.g. "+2.5 kg: all sets reached 12 reps").
  One tap goes back to last time's values.
- **When to add weight**: every planned set reached the top of the rep range, and the user did not log 0 reps left. A missing "reps left"
  is unknown, not 0, and must not block the increase.
- **Step size**: the app's + / − steps (`stepFor`), with an optional own step per exercise.
- **No progress for 3 cycles**: say that it is stuck, and offer one set to failure or a similar exercise. **No lighter week** (not chosen).

## Proposed design (not built, change freely)
- `js/logic/progress.js`: pure, no DOM. `suggestNext(ex, workouts, item, settings)` → `{ kg, reps, reason, last }`, always calculated, never stored.
  - Compare with the **last** workout that has the exercise, using the rep range and `plannedSets` saved in that workout's entry, not today's plan.
    Without a plan: `DEFAULT_REPS`.
  - Top reached → one step more, reps back to the bottom of the range. Not reached → same weight, one rep more than last time, up to the top.
    First time, or nothing to compare → as today (`draftFor`), without a reason.
  - Big steps on light weights (5 → 7.5 kg is +50%): estimate the reps with Epley, `w × (1 + reps / 30)`. If they fall well below the range,
    first suggest more reps at the same weight.
  - Several sets below the range in two workouts in a row → suggest one step less. (Not asked for: mention it to the user.)
  - `toFailure` sets don't count as normal sets, but they are the best input for the estimated 1RM.
- Stuck = no better estimated 1RM, weight or reps over the last 3 workouts that have the exercise. Similar exercise: reuse `sortBySimilarity()`
  and the swap picker. Set to failure: reuse `setFailure` / the existing button, offered for the last set.
- New optional exercise field for the own step (for example `stepKg`, stored in kg), also on library overlays: add it to `combineExercises` and the
  exercise form. The + / − buttons should use it too.
- Finish summary or cycle complete: a short list of what went up. Optional; keep it small.

## Easy to get wrong
- Steps are in the exercise's own unit (lb or kg); stored values are kg. Go through `shownWeight()` / `storedWeight()` and round in the shown unit.
- Assisted exercises are negative kg: progress means less assistance, never past 0.
- Bodyweight with 0 kg: Epley on the load alone gives 0. Suggest reps first, then added weight.
- Timed exercises have seconds and no rep range; cardio gets no suggestion.
- Never compare loads across exercises or machines (data rule 7).
- An exercise can be in two sessions of a cycle, a workout can be a shortened one (fewer `plannedSets`), and a superset partner is a normal exercise here.
- Sets already logged today win over the suggestion: it only fills the first set.
- Past workouts (`w.end` set) must not get suggestions.

## Checks before the pull request
`node --test`, then the app in Chromium at 360 px with the user's backup (never committed), light and dark, updating from the live version.
Version 0.11.0 in `js/version.js` and `sw.js`, new files in the `sw.js` list, sections in `TESTING.md`, `DECISIONS.md` and `V1-PLAN.md`,
one line in `js/ui/help.js`. In tests, use library exercises and made-up numbers only.
