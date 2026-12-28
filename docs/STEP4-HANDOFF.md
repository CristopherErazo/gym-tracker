# Step 4 handoff (optimiser), 2026-12-28

State: **4a is built (v0.9.0)**: goals, targets, suggestions, adjusting the rest of a cycle. **4b is not started.** Delete this file when 4b is done.

## Read only what you need (keeps the context small)
`CLAUDE.md`, this file, the v0.9.0 section of `DECISIONS.md`, then `js/logic/optimizer.js`, `js/logic/goals.js`, `js/logic/plans.js`,
`js/logic/timing.js`, `js/ui/suggest.js`, `js/ui/cycle.js`. Open `js/ui/workout.js` (about 1000 lines) with grep only.

## 4b: what the user asked for
- Session styles: short (about 75 min), normal, long (about 105 min). What a short session drops moves to later sessions of the cycle.
- Supersets, only between exercises without shared muscles (product of the muscle weights about 0).

## What 4a already offers
- One-off items per session: `withAdjusted(plan, { sessionId: items })`, read through `cycleStatus()`. A short session can use the same field.
- `optimize({ sessions, targets, base, maxMinutes, spread, maxChanges })` takes any list of sessions; `cycleForecast()` gives what is
  done, what is needed and what will be missing. Today it has one time limit for all sessions; styles need one per session.
- `estimateMs()` counts every set and change of exercise; a superset saves most of the rest between sets.
- Check suggestions on a real backup, not only in tests: the weights in `COST` were tuned that way.

## Checks before the pull request
`node --test`, then the app in Chromium at 360 px with the user's backup (never committed), light and dark, updating from the live version.
