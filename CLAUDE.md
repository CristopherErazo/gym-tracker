# CLAUDE.md

Gym Tracker: an offline-first Progressive Web App for logging gym workouts and seeing which muscle groups were trained this week. Personal data stays on the phone (IndexedDB). Hosted free on GitHub Pages: `https://cristophererazo.github.io/gym-tracker/`.

Long-term vision and roadmap: `docs/VISION.md`. Current work towards v1.0 (plan, open decisions, handoff): `docs/V1-PLAN.md`. Dated decisions and interview answers: `docs/DECISIONS.md` (add an entry for every new decision).

The user's in-app notes (developer mode) arrive as a Markdown export: handle them as described in `docs/FEEDBACK.md`.

## Architecture

- Plain HTML, CSS and JavaScript (ES modules). **No framework, no build step, no backend, no runtime npm dependencies, no CDNs.** Third-party code is copied into `vendor/`.
- `index.html`, `styles.css`, `manifest.json`, `sw.js` (offline cache) in the root.
- `js/app.js` and `js/ui/*`: screens. `js/db.js`: IndexedDB access. `js/logic/*`: pure functions (no DOM, no IndexedDB), tested in Node.
- `data/exercises.json`: read-only exercise library shipped with the app.
- Muscles: 13 groups (`constants.js`, used for weekly totals) are the parents of 19 regions (`js/logic/muscles.js`). `exercise.muscleWeights` holds 1 / 0.5 / 0.25 per region. Name-based tag suggestions: `js/logic/knowledge.js`.
- Body map: drawing in `vendor/`, shape-to-muscle mapping in `js/logic/bodyshapes.js`, rendering in `js/ui/bodymap.js`, sets per region in `js/logic/coverage.js`.
- Plans (cycles of sessions): `js/logic/plans.js` (record format at the top), time estimates `js/logic/timing.js`, screens `js/ui/plans.js` (building) and `js/ui/cycle.js` (Today). Progress is calculated from the workouts' `planId` / `sessionId` / `cycle`.
- Goals and suggestions: targets per muscle `js/logic/goals.js`, search and reasons `js/logic/optimizer.js` (all weights in `COST`), screens `js/ui/suggest.js`.
- Supersets: `js/logic/supersets.js` (pairs share a `supersetGroup`). Shorter or longer today: `js/logic/styles.js`, `js/ui/session-style.js`.
- Progression: weight and reps for today `js/logic/progress.js` (own step per exercise: `stepKg`), shown by `suggestionBox` in `js/ui/workout.js`.
- Execution figures: poses, tips and which exercise gets which figure `js/logic/figures.js`, drawing and sheet `js/ui/figure.js`. `docs/figures.html` shows all of them at 5 moments. The pose format, including moving pads, shortened limbs and the front and back views, is at the top of `figures.js`; ids never change.
- Charts and progress: numbers `js/logic/insights.js`, drawing `js/ui/charts.js`, screen `js/ui/insights.js` (History → Progress; weight and waist in `js/ui/body.js`).
- Readiness, pain notes, posture check: record formats at the top of `js/logic/wellbeing.js`, cards and sheets `js/ui/wellbeing.js`.
- Today: `js/ui/today.js` (To do card, muscle card), rows of the muscle list `js/logic/muscleview.js`.
- Exercise list in Settings: filters and order `js/logic/browse.js`, screen `renderExerciseManager` in `js/ui/settings.js`.
- Merged exercises: `js/logic/merges.js`. For calculations over the history use `trainingLog()` (`js/store.js`), which reads merged exercises as their target; never save its copies.
- A workout against its plan: `js/logic/vsplan.js` (`workout.planned`), shown on past workouts and the finish summary.
- Changes to the current cycle: exercises done early `js/logic/early.js`, fewer or more sessions `js/logic/refit.js`. Where an exercise was felt: `js/logic/felt.js`. Screens have the same names in `js/ui/`; the bar back to a running workout is `js/ui/backbar.js`.
- This repository is public: never commit the user's backup, review file or anything taken from them.
- All paths are relative (the app lives under `/gym-tracker/`).

## Data rules (non-negotiable)

1. The log stores only facts. Suggestions, stats, recovery and weekly totals are always calculated, never stored. One exception (2026-12-30): the suggestion shown when an exercise's working sets began is a fact and is kept (`workout.exercises[].suggested`).
2. Every record has an `id` (UUID; library exercises use fixed `lib-*` IDs) and an `updatedAt` timestamp.
3. The database stores `schemaVersion`. Older data: save an automatic backup in IndexedDB, then migrate in order. Newer data: refuse to write and ask the user to update the app.
4. Never change what an existing field means; add a new field instead.
5. Only add fields, never remove them. New fields are optional; missing means unknown.
6. Exercise IDs never change. Archive (`archived: true`), never delete. Splits/merges need an explicit migration.
7. Weight is in kg. Dumbbells: per hand. Assisted exercises: negative kg. Never compare loads across machines. Bodyweight: 0 or the added load.
8. Dates are ISO 8601 strings with timezone offset.

Also: deletes are tombstones (`deleted: true`), import merges by `id` keeping the newer `updatedAt`. Before any data-format change, remind the user to export a backup.

## Conventions

- Small modules, plain functions, `const`/`let`, no classes unless they help.
- Keep logic out of UI code so it can be tested.
- Mobile first: large tap targets, one-handed use, light and dark mode.
- English UI text. Metric units.
- The user works mostly from their phone: keep messages short, give numbered tappable steps for GitHub tasks.

## Run and test locally

- Serve: `python3 -m http.server` in the repo root, open `http://localhost:8000`.
- Tests: `node --test` (Node's built-in runner; tests in `tests/`).
- Manual checklist: `docs/TESTING.md`.

## Release checklist

1. Bump `APP_VERSION` in `js/version.js` and the cache version in `sw.js` (they must match).
2. If the data format changed: increase `schemaVersion`, add a migration, test it on a real export from the user, confirm the pre-migration backup works.
3. Run `node --test` and go through `docs/TESTING.md`.
4. Open a pull request; the user merges to `main`. GitHub Pages publishes in about a minute.
5. On the phone: open the app, accept the update prompt, check the data is intact.
