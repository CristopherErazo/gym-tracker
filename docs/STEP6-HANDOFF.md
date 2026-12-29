# Step 6 handoff (execution figures), 2026-12-29

State: v0.12.0 has the first 6 figures (bench press, lat pulldown, squat, Romanian deadlift, curl, lateral raise). **Postponed by the user (2026-12-29).** Next, when they ask for it: the second batch, about 24 more,
after the user has judged the look on the phone. Delete this file when step 6 is done.

## Before drawing more
Ask the user about size, line thickness, speed, colours and tips, and apply that to the first six. Their answers so far: `DECISIONS.md`, section v0.12.0.

## Read only what you need
`CLAUDE.md`, this file, `js/logic/figures.js` (pose format at the top), `js/ui/figure.js`. Skip `VISION.md` and `vendor/`.

## Adding a figure
1. An entry in `FIGURES`: two poses with the same keys, `box` (visible area), `props`, `held`, `pattern`, 2–3 tips. Ids never change once released.
2. New equipment: `propHtml` (standing still) or `HELD` (in the hands) in `js/ui/figure.js`.
3. `LIBRARY` (by id) and `NAMES` (whole name after `FILLER`, plus equipment). Update the library list in `tests/v12.test.js`, and add names that must **not** match.
4. Look at it in `docs/figures.html`, light and dark, then in the app at 360 px.

Which ones next: count the exercises in the user's backup by movement, on this machine only. Don't write the result into the repository.

## Learned from the first batch
- Knees and elbows can only bend one way in the side view. A bar on the back is the exception (`handOn`): the elbows really point down and out.
- Arms that move towards the viewer look too long in the side view (bench press, wide pulldown). Choose the hand path so that the end pose looks right.
- Dumbbells are drawn end-on. A hammer curl needs one drawn from the side.
- Hip abduction, flies and face pull need the front view. It has only straight standing legs so far, and no equipment.
- Exercises that share a movement but look different (incline and flat press, seated and lying leg curl, face pull and rear delt fly) need their own figures.
