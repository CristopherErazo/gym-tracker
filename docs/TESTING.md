# Manual test checklist

Run `node --test` first. Then go through this on the phone (Chrome on Android), and on iPhone Safari when a friend uses the app.

Before testing a release that changes the data format: **export a backup first**.

## Install and offline
- [ ] Open `https://cristophererazo.github.io/gym-tracker/` in Chrome → menu ⋮ → "Install app" (or "Add to home screen").
- [ ] Open it from the home screen: it opens full screen, without the browser bar.
- [ ] Settings → Persistent storage says "Granted".
- [ ] Turn on airplane mode, close the app fully, reopen it: everything works.

## Full workout
- [ ] Start a workout. Add 5 exercises, 3 sets each. Create one new exercise mid-session (about 15 s).
- [ ] Each exercise starts with Setup (machine note, weight, reps) → "Start sets".
- [ ] Sets screen shows only the next set and a big Done button; repeated sets need no typing.
- [ ] After Done, the big rest countdown fills the screen and returns to the next set by itself.
- [ ] "Change weight / reps" changes the values for the following sets.
- [ ] Rest timer starts after each working set; the phone vibrates (and beeps) at the end.
- [ ] Toggle warm-up: warm-up sets are marked "W" and don't start the timer or count on Today.
- [ ] Edit a set (tap its chip), delete a set, reorder exercises (⋯ menu in the list), add a note.
- [ ] Close the app mid-workout (swipe it away), reopen: workout and sets are all there; "Resume workout" on Today.
- [ ] Finish: the summary is right. Today shows the right sets per muscle.
- [ ] Next workout: "Last time" shows the previous sets and the values are pre-filled from them.

## Backup
- [ ] Settings → Export backup → share to Google Drive (or download). The backup banner disappears.
- [ ] Import the same file: preview says nothing to import (no duplicates).
- [ ] On another browser/phone (or after clearing site data): import → History, Body and Settings are all restored.
- [ ] Export CSV: two files (sets, body) open correctly in Google Sheets.

## Update
- [ ] After a new release is merged, open the app: "New version available – Tap to reload" appears (may need closing and reopening once). Tap it: Settings shows the new version, data is intact.

## Look
- [ ] Light and dark mode (phone setting) both readable. Usable with one thumb.
- [ ] Settings → Text size: Normal, Large, Extra large all fit without overlapping.

## Pounds
- [ ] On an exercise, switch kg | lb: the weight converts, "Last time" shows in lb, next session pre-fills in lb.
- [ ] Today and CSV still work (CSV has kg plus the entered unit).

## Sets, cardio and reminders (v0.4)

- [ ] Start a workout: the ⚖️ weigh-in card shows; save a weight → it disappears and appears on Body. "Not today" hides it until tomorrow.
- [ ] The ⏱ clock counts every second on the list and on an exercise.
- [ ] Setup: type a machine setup, switch kg → lb → kg: the text is still there. Set sets to 3, Start sets → "Set 1 of 3" and 📌 line.
- [ ] Sets 1–2 start the rest; set 3 shows "Exercise complete" with no rest. "One more set" → "Set 4 of 4". "Next: …" opens the next unfinished exercise.
- [ ] Next workout: the same exercise starts with 3 sets and the machine setup filled in.
- [ ] Assisted pull-up: label "Assistance (less = stronger)", value positive, history shows "assist 30 × 8".
- [ ] Treadmill: fill only time and distance, save → complete screen, no rest. Overview shows "12 min · 1.6 km".
- [ ] Rest alarm is clearly audible with media volume at half.
- [ ] Chrome ⋮ → tick Desktop site → banner "Text looks tiny?" appears; untick → gone.
- [ ] Settings → Workout: move Beep volume, tap 🔊 Test: three soft tones, louder at 100%, silent at 0%.
- [ ] Setup: tick "🔥 Start with a warm-up set" → first set shows "Warm-up set" at about half the weight; after saving it, no rest timer and Set 1 is back at the working weight.

## Warm-up blocks, reminders, reorder (v0.5)

- [ ] Workout: 🔥 Start warm-up → timer counts; ✎ Details → pick muscles + note; ■ Finish → "✓ N min". 🧘 Stretching appears after the first exercise.
- [ ] Finishing the workout while stretching runs ends it; the summary shows Warm-up / Stretching minutes.
- [ ] "⚖️ Log weight" pill shows on every tab during a workout; saving or "Not today" hides it.
- [ ] Settings → Beep volume 150% / 200% → 🔊 Test is louder than 100%, still a beep.
- [ ] Edit exercise → tick "per hand / per side" on a cable exercise → weight label says "(per hand)".
- [ ] Drag ⠿ to move an exercise up/down; the order is kept after reload.
- [ ] Add exercise list: never-done exercises show "New".
- [ ] Settings: tap Default rest, Sets per exercise and a weekly target: the keyboard stays open and the new value is kept.

## Foundations (v0.6)

- [ ] After updating: History, weekly totals and settings are the same as before.
- [ ] Today shows "Check the muscles of N exercises" (only for exercises you created). Accept one, change another; the count goes down. "Hide" removes the card; Settings → Exercises still offers it.
- [ ] New exercise: type "Face pull" → Rear delts turns on by itself. Tap a muscle: main → ½ → ¼ → off.
- [ ] After a set, the rest screen asks how many more reps you could have done. One tap marks it; the set shows "· 2 left". Settings → Workout can turn the question off.
- [ ] Last set: "Do this set to failure" → enter the reps you got, tap Done once → set shows "to failure"; "One more set" goes back to the planned reps.
- [ ] Edit exercise → bar or machine weight 20 → the weight screen shows "Total … = … kg".
- [ ] Old sets with a "How hard?" value can still be edited, and the CSV still has it.

## Body map (v0.7)

- [ ] Today shows the muscles; "Last 7 days" / "This week" changes it. Tapping a muscle shows its sets and exercises; tapping it again clears it. Readable in light and dark mode.
- [ ] "All muscles as a list" shows the same numbers.
- [ ] Exercise setup shows a small map; tapping it opens the large one.
- [ ] Edit exercise: tapping the body changes the muscle, and the chip below changes with it.
- [ ] Finish summary and a past workout show the map of that workout.
- [ ] The new icon appears on the home screen (Android can take a day or more; don't uninstall to force it, that can delete the data).

## Cycles (v0.8)

- [ ] After updating: History, Today's weekly list and settings are the same as before.
- [ ] Today → Build a cycle → add a session from a past workout and an empty one; add exercises, change sets and reps, drag to reorder, swap one (similar exercises come first).
- [ ] Today shows the cycle, "Next" and a time. Start it: the exercises are in the list, with the planned sets, and "~N min left".
- [ ] Changing the number of sets in a planned workout doesn't change it for workouts outside the cycle.
- [ ] Finish: the summary shows "Cycle 1: 1 of N done". Muscle map → This cycle → Still missing gets lighter.
- [ ] Skip a session and undo it. Do the sessions in another order. When all are done, the next start begins cycle 2.
- [ ] "Start without the plan" works as before. Then ⋯ → "Counts as session" links that workout to the cycle.
- [ ] Export, then import on another browser: the cycle and its progress are there.

## Goals and suggestions (v0.9)

- [ ] After updating: History, Today and the cycle are the same as before; nothing about goals shows on Today.
- [ ] Cycle → Choose a goal → time limit, change one muscle, "Back to the goal's own values". Done: muscles that are short are orange, the rest is under "On target".
- [ ] Suggest changes: every change has a reason. Untick one: the times and "After this" change. Apply: only the ticked ones are in the sessions.
- [ ] "Never suggest this": the exercise is gone from the list at once. Undo in Settings → Exercises → the exercise.
- [ ] Skip a session on Today: To do shows "This cycle will end short". Adjust the rest → those sessions show "adjusted", the cycle itself (✎) is unchanged.
- [ ] Open an adjusted session: "Back to the plan" undoes it. Starting it uses the adjusted exercises. Editing its exercises in the cycle ends the adjustment.
- [ ] "Not now" hides the message until the next session is done or skipped. The next cycle starts as planned.
- [ ] ⋯ → Make a copy keeps the goal and priorities.

## Supersets, shorter or longer today (v0.10)

- [ ] After updating: History, the cycle, its goal and any adjusted sessions are the same as before.
- [ ] Session of a cycle: ⋯ → Superset with… lists only exercises for other muscles. Both show 🔗 and stand together; moving one moves both; the time goes down. End it again.
- [ ] "Save time with supersets" offers pairs with the minutes saved.
- [ ] In a workout with a superset: after a set the app opens the other exercise; the rest starts after both. "Reps left" asks about the exercise just done. The last sets end without a rest.
- [ ] ⋯ in a workout without a plan can start and end a superset too.
- [ ] Today → Other ways → Shorter or longer → 60 min: supersets, what is left out and where it goes. Switch supersets off. Start: the workout has the shorter list in the planned order, later sessions show "adjusted", the cycle (✎) is unchanged.
- [ ] A session shorter than 75 min → Long: adds something, or says nothing is missing.
- [ ] All sessions done → Shorter on the first one: starts a new cycle with the short session.

## Weight and rep suggestions (v0.11)

- [ ] After updating: History, the cycle and its progress are the same as before.
- [ ] Exercise where all sets reached the top of the range last time: the weight is one step up, reps at the bottom, with the reason. "Last time" puts the old values back, 💡 the suggestion.
- [ ] Same with 0 reps left logged last time: same weight, and it says why.
- [ ] Exercise below the top: same weight, more reps. First time, cardio, timed: no suggestion.
- [ ] kg | lb on the setup screen: the reason and both values change with it. Assisted machine: "−5 lb assist" when it gets harder.
- [ ] Edit exercise → Weight step: + / − and the suggestion use it. Empty again: the usual step.
- [ ] After 3 workouts without progress: "Last set to failure" switches on by itself at the last set; "Similar exercise" replaces it today and keeps sets and reps.
- [ ] Between sets the values stay as chosen. A past workout shows no suggestions.
- [ ] Finish summary: "Went up" lists the right exercises.
- [ ] Settings → Workout → Suggest weight and reps off: starts from last time's values, as before.

## Execution figures (v0.12)

- [ ] After updating: History, the cycle and its progress are the same as before.
- [ ] Setup screen of Lat pulldown: "▶ How to do it" opens the figure, moving; lowering is slower than lifting. Pause and play, by the button or by tapping the figure.
- [ ] Close with ✕ and with the phone's back button. Leave the app and come back: the figure goes on.
- [ ] Leg press, Treadmill: no button, the screen looks as before.
- [ ] Between sets, and in a past workout: tap the muscles under the name → "▶ How to do it".
- [ ] Edit exercise → Figure: None hides the button, another figure replaces it, Automatic brings back the usual one.
- [ ] Dark mode; text size A++; phone set to reduced motion ("Remove animations"): start and end side by side, nothing moves.

## Charts, readiness, pain, posture (v1.0)

- [ ] After updating: History, the cycle and its progress are the same as before.
- [ ] History → Progress: sets per week; choose a muscle; Cycles. Touch a bar: its value stands above the chart.
- [ ] Tap an exercise: its chart and workouts; tapping a workout opens it. Also from the muscles sheet → "📈 Progress".
- [ ] Assisted machine: "less = stronger". An exercise in lb shows lb. Cardio shows minutes.
- [ ] Start a workout: "How do you feel?" Answer, change an answer, close with ✕. After the first set it is one line. Settings → Workout switches it off.
- [ ] ⋯ on an exercise → "🩹 Something hurts": joint, muscle on the body, side, strength. It shows in the workout; tap to change or delete. The next workout with that exercise shows it in the blue box.
- [ ] Past workout → ⋯: "How I felt" and "Something hurt" work there too.
- [ ] Body: weight with its average; posture check; edit an entry with a posture check.
- [ ] Developer mode: finish a workout → "💡 How did the app do today?" saves a note.

## Notes from the test week (v1.1)

- [ ] Export a backup, then update: History, the cycle and its progress are the same as before.
- [ ] During a workout open another tab: the bar shows the exercise and the rest time; one tap returns to that exact exercise.
- [ ] After a set choose the reps left: it becomes a badge. Tap the badge to change it.
- [ ] Workout list: 🏃 Cardio is on top, then the warm-up. Pick a machine and log it. The add-exercise list has a Cardio chip.
- [ ] Drag exercises to another place in a workout with cardio: the order stays right.
- [ ] Setup screen: last time and today stand side by side per set; "Use last time" and back again.
- [ ] Workout list: the muscle map shows done and missing; an extra exercise changes it. Tap it for the list per muscle.
- [ ] Complete an exercise → "Where did you feel it?": tap muscles for strong, some, off. Next time it shows on the setup screen.
- [ ] Do an exercise of a later session as an extra: the finish summary and Today offer to take it off there. History stays the same.
- [ ] Today → Other ways → Fewer or more sessions: the preview shows what is left out; going back to the original number brings it back.
- [ ] Edit exercise → Merge into…: history and progress are joined, the cycle uses the other exercise. Undo restores both.
- [ ] A cycle without a goal shows this in To do. "How suggestions work" opens from the goal and from ?.
- [ ] Today: the cycle with Start on top; tap a letter for that session; "Other ways to train today" has shorter or longer, without the plan, fewer or more sessions.
- [ ] Today → To do: opens and closes; the number goes down when something is done or hidden. The backup reminder is in it, and still a banner on other tabs.
- [ ] Today → Muscles: map beside the list, most missing first; This cycle, 7 days, This week change both. Tap a muscle on the map or in the list; "Show all muscles" has the weekly list and when each was last trained.
- [ ] Dark mode; text size A++; airplane mode.

## Muscles in the exercise list (v1.1.1)

- [ ] Settings → Manage exercises: every exercise shows its body map and its muscles with 1, ½ or ¼; cardio shows none. Search and "Show archived" stay quick.
- [ ] Tap one, change a muscle, save: the list shows the change.

## Filter and order the exercise list (v1.1.2)

- [ ] Settings → Manage exercises: Muscle, Equipment and Show can be combined, also with the search; the number of exercises follows. "Clear filters" brings everything back.
- [ ] A muscle: the exercises where it counts 1 come first, then ½, then ¼.
- [ ] Order by main muscle shows headings; last done and most done show the number of workouts and when.
- [ ] Open and save an exercise: the filters are still there.

## Notes of 2026-12-30 (v1.2.0)
- [ ] Sets and Rest screens: "＋ set" adds a dot; "− set" stops at the sets done; removing the last open set shows "Exercise complete".
- [ ] Today: switch This cycle / 7 days / This week; the colours mean the same on each, with the legend under the map. In the weeks, tapping a muscle shows its group.
- [ ] Start a session, do fewer sets of one exercise, more of another, add one: finish → "Vs plan" shows them, also later from History.
- [ ] A workout without a session has no "Vs plan" switch.
- [ ] Export a backup after a workout with suggestions: the exercise entries have `suggested`.

## Execution figures (v1.3.0)
- [ ] Open ▶ on the exercises you do most: the movement is right and nothing jumps, in light and dark mode.
- [ ] ✎ Edit exercise → Figure lists all of them; choosing one works.

## Pictures in session lists (v1.3.1)
- [ ] Workout list, Today → tap a session letter, and editing a session show a picture per exercise; tapping one plays it.
- [ ] Dragging to reorder still works; long names still fit on the phone.

## New Workout tab (v1.4.0)
- [ ] Cards: tapping the card or Start opens the exercise, the picture plays the movement, ⋯ opens the options, ⠿ reorders.
- [ ] Muscles, Cardio, Warm-up and Feel work; after adding cardio or a warm-up its card replaces the button.
- [ ] A past workout from History still shows its map, warm-up and cardio.
