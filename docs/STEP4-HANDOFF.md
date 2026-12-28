# Step 4 handoff (optimiser), 2026-12-28

State: v0.8.0 (step 3) is merged and live. **No step 4 code exists yet**, only this design. Delete this file when step 4 is done.

## Read only what you need (keeps the context small)
`CLAUDE.md`, this file, then `js/logic/plans.js`, `js/logic/timing.js`, `js/logic/coverage.js`, `js/ui/plans.js`, `js/ui/cycle.js`.
Open `js/ui/workout.js` (1000+ lines) with grep only; skip `VISION.md` and old sections of `DECISIONS.md`.

## User's answers (record them in DECISIONS.md)
- Two pull requests. **4a first: suggestions** (targets, smallest set of changes with reasons, re-plan after a swap or skip).
  4b later: short/normal/long sessions, supersets.
- The gym has all of these; add them to `data/exercises.json`: hip abduction machine, face pull (cable), chest-supported row,
  cable glute kickback, cable hip abduction. `knowledge.js` already has rules for their muscles.
- Muscles outside the main goal (posture + glutes): moderate, about 6–10 sets per cycle, over two sessions where possible. Main goal: 10–16.
- Known: short session about 75 min, extended about 105.

## Proposed design for 4a (not built, change freely)
- `js/logic/goals.js`: templates (posture + glutes, muscle gain, fat loss, general fitness) give each region a priority:
  focus 10–16, normal 6–10, light 4–6, off = no target. Posture focus: mid_back, rear_delts, glutes.
  Off: front_delts, upper_traps, forearms, obliques, adductors. The rest: normal.
- New optional plan fields: `goal`, `priorities` (only the user's overrides per region), `maxMinutes`. New optional exercise field
  `noSuggest` (also on library overlays: add it to `combineExercises`). "Make a copy" of a cycle must copy the plan fields.
- `js/logic/optimizer.js`: pure and deterministic. Hill climbing over single moves (± sets, add, remove, swap) on
  score + cost of the changes against the current plan, so few edits win. At most about 8 changes; new exercises start at 3 sets.
  - Score: squared shortfall (focus weighs more), small overshoot penalty, muscle trained in only one session, more than 10 sets of a
    muscle in one session, heavy muscles in back-to-back sessions, minutes over `maxMinutes` (5 min tolerance), similar exercises in one session.
  - Prefer exercises already done. Respect equipment, archived and `noSuggest`. Each change carries its reasons.
  - Reuse `similarity()`, `estimateMs()`, `plannedCoverage()`. `gapOf()` recalculates on every call: cache it before using it in a loop.
- Two uses: (a) improve the cycle permanently (cycle screen); (b) adjust only the rest of the current cycle when done + remaining
  falls short of what was planned. For (b) store one-off items on the current cycle, e.g. `cycles[last].items = { sessionId: [...] }`,
  used by `cycleStatus` and `startSession`, ignored in the next cycle, dropped when that session is edited.
- Screens: goal + time + priorities (`#plans/<id>/goal`), targets per muscle on the cycle screen (short in orange),
  suggestions sheet with a checkbox and reason per change plus "Never suggest", and a hint on Today when the cycle will end short.

## Checks before the pull request
`node --test`, then the app in Chromium at 360 px with the user's backup (never committed), light and dark, updating from v0.8.0.
Version 0.9.0 in `js/version.js` and `sw.js`, new files in the `sw.js` list, sections in `TESTING.md`, `DECISIONS.md` and `V1-PLAN.md`.
