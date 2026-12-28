# Step 6 handoff (execution figures), 2026-12-29

State: v0.11.0 (step 5) is merged and live. **No step 6 code exists yet**, only this design. Delete this file when step 6 is done.

## Read only what you need (keeps the context small)
`CLAUDE.md`, this file, `js/ui/bodymap.js` (how the app draws SVG), then `js/logic/knowledge.js` (`PATTERNS`, `suggestFromName`, `RULES`).
In `js/ui/workout.js` (1000+ lines) use grep and read only the `top` template in `renderFocus` (the `with-map` block) and `openMuscles`.
In `js/ui/exercise-form.js`: `PATTERNS` select, `onsubmit`. In `js/logic/exercises.js`: `combineExercises`.
Skip `VISION.md`, `vendor/` and old sections of `DECISIONS.md`.

## User's answers (record them in DECISIONS.md)
- **Where**: a small ▶ button next to the body map on the setup screen opens the figure large in a sheet. Nothing moves on the setup screen itself.
- **Own exercises**: a figure is picked automatically from name, movement and equipment. In Edit exercise the user can choose another one, or none.
- **First batch**: about 6 figures (press, pull, squat, hinge, curl, raise), one pull request. The user judges the look on the phone. The rest (~30 in total) comes in a second one.
- **Text**: 2–3 short tips with each figure ("Back flat", "Lower in 2–3 seconds"). No list of mistakes.
- Decided earlier: our own simple figure, no photos and no free-exercise-db images, generic avatar.

## Proposed design (not built, change freely)
- `js/logic/figures.js`: pure, no DOM. `FIGURES = { id: { label, view: 'side' | 'front', poses, props, tips } }`.
  - A pose is joint angles, not points: `pointsOf(pose)` calculates the joints with fixed limb lengths, starting from an anchor that stays put
    (feet for a squat, hips for a seated press). At least 2 poses, start and end; the loop goes there and back.
  - `poseAt(figure, t)` interpolates with easing and a short hold at both ends. Lowering slower than lifting, so the tempo is visible.
  - `props`: bench, seat, bar, dumbbell, cable, floor. Few and simple; what is held follows the hand.
- `figureFor(ex)` → figure id or null: the user's choice, else a map for library ids, else name rules, else `pattern` + `type`.
  Better no figure than a wrong one: incline and flat press, seated and lying leg curl, or face pull and rear delt fly are different movements with the same pattern.
- `js/ui/figure.js`: SVG limbs as thick rounded lines plus head and torso, colours from the existing CSS variables, the far arm and leg lighter.
  The sheet shows the figure, play / pause, the tips and the muscle map. Colour the working limb only if it stays simple.
- New optional exercise field `figure` (figure id, or `'none'`), also on library overlays: add it to `combineExercises` and the exercise form
  ("Automatic", "None", then the figures). Figure ids never change once released.
- First 6, chosen to test different things: chest press (lying or seated), lat pulldown (cable), squat (feet fixed), Romanian deadlift (straight back,
  bar close to the legs), dumbbell curl (one joint), lateral raise (needs the **front** view).
- Which figures to draw next: count the exercises in the user's backup by pattern, on this machine only. Don't write the result into the repository.

## Easy to get wrong
- Some movements can't be read from the side: lateral raise, fly, hip abduction, face pull. Use the front view; don't force them into the side view.
- Interpolating angles: take the short way round (350° → 10°), and keep knees and elbows from bending the wrong way.
- Feet and hands that should stay put (squat, press on a bench, pull-up) slide when only angles are interpolated. Test them at several `t`, not only at the ends.
- Stop the animation when the sheet closes, the app goes to the background or the screen re-renders (the rest timer re-renders the focus screen). No loops left running: battery.
- `prefers-reduced-motion`: show start and end side by side, not moving. The app has no rule for this yet.
- The ▶ needs a large tap target; the body map next to it already opens `openMuscles` when tapped. 360 px wide, large text size and long exercise names must still fit.
- Cardio and exercises without a figure: no button, and the layout stays as today.
- Tips are general form advice, not medical advice. Keep them short and widely accepted.
- Past workouts can show the figure too; it changes no data.

## Checks before the pull request
- `node --test`. New tests: limb lengths stay the same at every `t`, fixed feet or hands stay put, joints bend the right way, every figure has 2–3 tips,
  `figureFor` for all library exercises and for made-up names, unknown → null, the user's choice wins.
- Look at every figure yourself: one contact sheet per batch with start, middle and end of each, light and dark. This is where most of the work is; expect several rounds.
- The app in Chromium at 360 px with the user's backup (never committed), updating from the live version, and with reduced motion.
- Version 0.12.0 in `js/version.js` and `sw.js`, new files in the `sw.js` list, sections in `TESTING.md`, `DECISIONS.md` and `V1-PLAN.md`,
  the new modules in `CLAUDE.md`, one line in `js/ui/help.js`. In tests, use library exercises and made-up names only.
- In the pull request, ask the user about the look: size, line thickness, speed, tips.

## Left over from step 5
Nothing open. Suggestions have only been tried in a browser, not yet through a whole cycle on the phone: ask the user how they felt, or look at their in-app notes.
