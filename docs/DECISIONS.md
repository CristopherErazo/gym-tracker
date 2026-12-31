# Decisions

Every decision, dated, with a one-line reason. Newest at the bottom of each section. Add new entries; don't rewrite old ones (mark them superseded instead).

## Interview answers (2026-12-19)

| # | Topic | Answer | Reason / note |
|---|---|---|---|
| 1 | Phone | Android, Chrome, recent Android (12+) | Main target; iPhone Safari only needs to work for friends. |
| 2 | Goal | General fitness | Weekly balance across muscle groups matters more than max strength. |
| 3 | Schedule | 4–5 days a week, 60–90 min | Shapes the phase 2 split and session-length cap. |
| 4 | Injuries | None | No movements excluded. |
| 5 | Gym plan (*scheda*) | None | Discovery week will be free-form logging. |
| 6 | Language | English | Simpler; exercise names can be renamed. |
| 7 | Muscle groups | Keep the 13-group list unchanged | Enough for a weekly overview; changing it later needs a migration. |
| 8 | Secondary muscles in weekly totals | Don't count (0) | User's choice; only main muscles count. Easy to change later since totals are calculated (data rule 1). |
| 9 | Weekly set target | 8 per muscle group (placeholder) | Lighter starting point; adjustable per group in Settings. |
| 10 | Rest timer | 90 s, vibration plus a short beep (beep can be switched off) | Default from the handoff. |
| 11 | RPE | Optional, hidden by default (tap to show) | Doesn't slow logging. |
| 12 | Body measurements | Weight plus waist (cm) | Only what the user will actually measure; more can be added as new optional fields. |
| 13 | Equipment | Machines, dumbbells + benches, barbells + racks, cables + pull-up bar | All types enabled by default. |
| 14 | Starter library | ~30 exercises as listed in VISION section 8 | User can add their own mid-workout. |
| 15 | Repository | `CristopherErazo/gym-tracker` (public) | App address: `https://cristophererazo.github.io/gym-tracker/`. |
| 16 | Publishing | Pull requests that the user merges | User sees and approves each change. |
| 17 | Friend | Maybe later | Equipment setting stays in v1, no extra emphasis. |
| 18 | Other changes | None | Build v1 as specified. |

## Technical decisions (2026-12-19)

- **ES modules, no build step.** Browser loads `js/*.js` as modules; Node tests import the same files. A tiny `package.json` with `"type": "module"` exists only so Node treats `.js` as ES modules (no dependencies).
- **Pure logic lives in `js/logic/`** (no DOM, no IndexedDB) so it can be tested with `node --test`.
- **Workout record holds an ordered `exercises: [{ exerciseId, note }]` list** next to `sets`. Reason: v1 needs "reorder exercises", per-exercise notes, and exercises added before their first set; set order is still taken from each set's `at`.
- **Deletes are tombstones** (`deleted: true` plus a new `updatedAt`) for workouts, body entries and user exercises. Reason: otherwise importing an older backup would bring deleted records back. Tombstones are hidden in the UI and kept in exports.
- **Merge granularity is the whole record** (a workout including its sets). Newer `updatedAt` wins. Sets still have their own IDs for future finer syncing.
- **Library exercise IDs are fixed readable strings** (e.g. `lib-lat-pulldown`), not UUIDs. Reason: they ship with the app and must be identical on every phone. User exercises use UUIDs.
- **Library exercises are read-only; the user's note and archived flag for them are stored as an overlay** record in the user's `exercises` store with the same ID and `source: "library"`.
- **`fedbId`** on library entries links to the matching free-exercise-db entry (for phase 3 images). Optional.
- **Equipment filter uses the exercise `type`** (machine, dumbbell, barbell, cable, bodyweight, other). Finer per-machine lists can be added later.
- **Weeks start on Monday in the phone's local time** (Europe/Rome). "Recently trained" = a working set within the last 48 hours.
- **The in-progress workout is a normal workout with `end: null`**; only one can be open at a time.
- **App version** lives in `js/version.js` and must match the cache name in `sw.js`.

### Muscle mapping from free-exercise-db (2026-12-19)

| free-exercise-db | ours |
|---|---|
| abdominals | core |
| abductors | glutes |
| adductors | quads (closest; revisit if it matters) |
| biceps | biceps |
| calves | calves |
| chest | chest |
| forearms | forearms |
| glutes | glutes |
| hamstrings | hamstrings |
| lats | lats |
| lower back | lower_back |
| middle back | upper_back |
| traps | upper_back |
| neck | (ignored) |
| quadriceps | quads |
| shoulders | shoulders |
| triceps | triceps |

## Built in v1 (2026-12-19)

- **Timed exercises** (`measure: "time"` on the exercise, e.g. plank) log seconds in a new optional set field `sec`, so `reps` never changes meaning (data rule 4).
- **Assisted exercises** have `assisted: true`; the kg field then accepts negative values (assistance).
- **+/− step** for kg: 1 kg for dumbbell and bodyweight, 2.5 kg for others. The field can also be typed. Configurable steps belong to phase 2.
- **Settings that were never saved** count as the oldest possible version, so importing a backup on a new phone always restores the user's settings.
- **Rest timer state** lives in `localStorage` (UI state, not log data). Notification when rest ends only fires if the app is in the background and the user enabled it; Chrome may delay timers in the background, so the wake-lock toggle (on by default) is the reliable option.
- **Body entries** store `date` as a full ISO timestamp: the current time for today, 08:00 for a past day.
- **Pre-migration backups** are kept in the `backups` IndexedDB store and can be saved from Settings → About → Automatic backups.

## v0.2.0: clarity, text size, pounds (2026-12-19)

| Topic | Decision | Reason |
|---|---|---|
| Pounds | **Per exercise**: `exercise.unit` = `"kg"` (default) or `"lb"`; for library exercises it's stored in the user overlay. Toggle on the exercise card or in ✎ Exercise. | User's choice: some machines/dumbbells are labeled in lb. |
| Storage | Weight is still stored in **kg** (`set.kg`, 4 decimals so lb values round-trip exactly). New optional `set.unit` records the unit it was entered in. No schema bump: fields are only added and missing means kg. | Data rule 7 and 5. |
| Body weight | Stays kg. | User's choice. |
| Steps in lb | 5 lb (2.5 lb bodyweight). | Common lb plate/stack steps. |
| CSV | Two columns added at the end: `entered_unit`, `weight_in_entered_unit`. `kg` column unchanged. | Rule 4: never change a field's meaning. |
| Text size | Setting `textSize`: normal / **large (default)** / xl. Whole UI in rem so everything scales. | User found the UI too small. |
| Guidance | "How it works" guide (first launch + ? buttons), status pills on Today (Done / Resting / N to go / Not yet), step hint in the logger, ⓘ tips, consistent colors: blue = start/navigate, green = save/done, purple = rest/recovering, orange = warm-up/behind. | User didn't understand how to use the app. |
| RPE label | Shown as "How hard?" with a 6–10 scale and explanation. | Plainer than "RPE". |

## Exercise flow: setup → sets → rest (2026-12-19)

- **Each exercise opens on its own screen** (`#workout/<now|id>/<exerciseId>`), with three phases:
  1. **Setup** (first time in a workout): last time, machine setup note (saved on the exercise as `notes`), weight and reps, then "Start sets".
  2. **Sets**: only the next set's values in big type and a big green Done button. "Change weight / reps" and "More options" (warm-up, how hard, notes) are folded away.
  3. **Rest**: a full-size countdown with what's next; it returns to Sets when the rest ends. The small bottom rest bar is hidden on this screen.
  Reason: the user wants to set things up once and have a clean screen during sets.
- **The chosen values stay the default for every following set** until changed (before, each set was pre-filled from the matching set last time). Setup starts from the last working set of last time.
- **The workout overview** lists exercises with a sets summary and Start/Continue; reordering, notes and removing are in each exercise's ⋯ menu.
- No data change: this only changes the UI.

## v0.2.1: bigger text (2026-12-19)

- Text sizes raised and made relative to the phone's own font setting (percent of the browser default, so Android's font size adds on top): A ≈ 17px, **A+ ≈ 20px (default)**, A++ ≈ 23px, A+++ ≈ 26px (new). Reason: the user still found the text too small. Checked on a 360px-wide phone: no sideways scrolling at any size.

## v0.3.0: developer notes (2026-12-21)

- **Developer mode** (setting `devMode`, off by default) shows a 💡 button on every screen. One tap opens a sheet: text (keyboard dictation works), optional tags (bug / idea / confusing / design), Save. Reason: the user wants to capture ideas mid-workout with minimal effort.
- **Context is captured automatically** (route, screen, exercise, step, open panel, app version, text size, viewport) so notes can stay short and still be actionable.
- **New IndexedDB store `feedback`** (IndexedDB version 1 → 2, which only adds the store; existing data untouched). Included in JSON backups and merged on import like other records. No `schemaVersion` change: nothing existing changes meaning.
- **Export for Claude as Markdown** (share a `.md` file or copy to clipboard): a brief, tag summary, each open note with short id and context. Notes are marked done after a release; never deleted automatically. See `docs/FEEDBACK.md`.

## v0.4.0: notes from the gym (2026-12-22)

From the user's notes export of 2026-12-22 (note ids in brackets) and their answers:

- **Sets per exercise** [9f701575, 4defacb4]. Each exercise has a planned number of working sets: **4 by default** (setting `defaultTargetSets`), changeable on the setup screen and then **remembered per exercise** (new optional field `exercise.targetSets`, also on library overlays). Progress dots and "Set 2 of 4" show it like a checklist. "Sets planned today" in More options changes it for today only.
- **After the last planned set: no rest timer**, a green "Exercise complete" screen with a big "Next: <exercise> ›" (the next unfinished exercise in the list, otherwise the add list), plus "One more set" and "All exercises". "Exercise done" became "Finish early". Reason: the app shouldn't keep adding sets or make the user skip the rest.
- **Machine setup is no longer lost** [115bd5ba, 8ce24bc4]. Bug: changing kg/lb on the setup screen re-drew it and wiped the typed setup. The typed text now lives in the screen's draft and survives re-draws.
- **Two notes, clearer names** [3a60f2be]: 📌 **Machine setup** = remembered on the exercise and shown every time (seat, pads, pin); 📝 **Note for today** = only for this workout. The 📌 line on the sets screen is tappable to edit it without leaving.
- **Assisted machines** [69ae4300] are shown as a positive **"Assistance"** with "less = stronger" (e.g. "27.5 kg assist"). Still **stored as negative kg** (data rule 7), so nothing changes in the data.
- **Cardio** [4621f331]: new exercise kind `measure: "cardio"` (library: Treadmill, Stationary bike, Elliptical, Rowing machine; or tick "Cardio" when creating one). One entry with optional time, distance (km), speed (km/h), incline (%), calories and average heart rate, stored on the set as new optional fields `sec`, `distanceKm`, `speedKmh`, `inclinePct`, `kcal`, `hrAvg` (and `kg: 0`). Cardio doesn't count as sets for muscles or the "sets" total; the summary shows cardio minutes. The empty workout offers "🏃 Warming up on the treadmill? Log it". CSV export gets matching columns.
- **Weigh-in reminder** [d3e332b9]: at the start of a workout, a card asks for today's body weight until it's logged that day or "Not today" is tapped (remembered for the day only, in localStorage).
- **Workout clock** [f464f5c7]: a live ⏱ m:ss clock (h:mm:ss after an hour) on the workout list and on every exercise screen.
- **Louder rest alarm** [650db63b]: square-wave tones near full volume, two rounds of three (≈2 s), through a compressor. The phone's media volume still applies.
- **Tiny text** [22093a1a]: every note reported a 980px-wide screen, which is Chrome's "Desktop site" mode (it ignores the phone layout, so text size changes the page width instead). The app now shows a banner telling the user to untick it.
- **Data**: only new optional fields; `schemaVersion` stays 1 and older data needs no migration. Older app versions ignore the new fields.

## v0.4.1: smaller text sizes (2026-12-22)

- With Chrome's "Desktop site" mode turned off, the earlier sizes (picked while that mode shrank everything) were far too big. Now three sizes: **A ≈ 14px, A+ ≈ 16px (default), A++ ≈ 18px**. The old A+++ (`xxl`) is no longer offered; a saved `xxl` is shown as A++. No data change.

## v0.4.2: warm-up first, softer beep with volume (2026-12-23)

- **Warm-up as the first set** [769407bd]: "🔥 Start with a warm-up set" on the setup screen, and a visible "🔥 Make this a warm-up set" button on the sets screen until the first working set is saved (it was hidden in More options). A warm-up starts at about half the working weight (rounded to the exercise's step; assisted exercises keep their value), doesn't count, starts no rest timer, and afterwards the working values come back.
- **Rest beep** [c27dcc47]: the v0.4.0 loud square-wave alarm was annoying. Back to the original three soft tones, now with a **Beep volume** setting (`restVolume`, 0–100, default 60; 30 = the original loudness) and a 🔊 Test button in Settings → Workout. No data change.

## v0.5.0: warm-up blocks, reminders, reorder (2026-12-26)

From the notes export of 2026-12-26 and the user's answers:

- **Warm-up and stretching blocks** [37343090]: "🔥 Start warm-up" at the top of a workout and "🧘 Start stretching" after the exercises. Start/Finish records the time; optional muscle chips and a note ("what did you do?"); times editable. Stored on the workout as a new optional field `blocks: [{ id, kind: "warmup" | "stretch", start, end, muscles, note }]`. Only one block runs at a time; finishing the workout ends a running block. Blocks don't count toward weekly muscle sets; the finish summary shows their minutes. The user chose warm-up + cool-down stretch (not any number of blocks) because their routine isn't structured yet.
- **Weigh-in reminder everywhere** [54582740]: the workout-list card is replaced by a small "⚖️ Log weight" pill (bottom left) on every tab while a workout is running, until today's weight is saved or "Not today" is tapped.
- **Louder beep** [b6692c1f]: same three short tones, raised to ~2.0–2.6 kHz (cuts through music) and the volume slider now goes to 200%: above 100% the tone is soft-clipped (peak can't rise, but it sounds louder and slightly rougher).
- **Per hand / per side** [eea52584]: new optional exercise field `perSide` (also on library overlays). Default: per hand for dumbbells only. Checkbox in Edit exercise; the weight label shows "(per hand)". Weight stays the per-side number (as rule 7 does for dumbbells).
- **Drag to reorder** [d3481e44]: ⠿ handle on each exercise in the workout list; the page scrolls when dragging near the edges. Move up/down stays in the ⋯ menu.
- **Never-done exercises** [9fae72de]: in the add-exercise list, exercises with no logged sets get a "New" tag, muted name and a dashed left edge.
- **Data**: only new optional fields (`workout.blocks`, `exercise.perSide`); `schemaVersion` stays 1, no migration.

## v0.5.1: Settings keyboard fix (2026-12-27)

- Bug: tapping any number field in Settings closed the keyboard. The text-size handler used `closest('[data-size]')`, which also matched `<html data-size>`, so every tap re-saved the setting and redrew the screen. Now it only reacts to the A / A+ / A++ buttons, and only when the size changes.

## Road to v1.0: answers (2026-12-28)

| Topic | Answer |
|---|---|
| Muscles per cycle | Each muscle about **2× per cycle** (rotation of sessions, not tied to weekdays). |
| Goal | **Posture + glutes** first, general muscle gain second. |
| Schedule | 4–5 days a week. A **short** session is about 75 min; **extended** ones are longer (length not given; ask in step 3). |
| Execution figure | Start with a simple figure, then judge how it looks. |
| Build order | Steps 1 → 7 as in `V1-PLAN.md`. |
| Icon | Something along the lines of 1 (cycle ring) and 2 (progress line). Final pick in step 2. |

## v0.6.0: foundations for v1.0 (2026-12-28)

- **Muscle regions**: 19 regions, each with one of the 13 groups as parent (`js/logic/muscles.js`). Kept `lats` and `side_delts` separate although no free body-map drawing has them, because they matter for a posture goal; we draw those shapes ourselves in step 2.
- **Fractional weights** per exercise: new optional field `muscleWeights: { region: 1 | 0.5 | 0.25 }`. `primaryMuscles` / `secondaryMuscles` keep their meaning and are derived from the weights whenever the user edits or accepts muscles.
- **Today is unchanged**: weekly totals still count main muscles only (interview answer 8). The fractional counts are for the heat map and the optimiser (steps 2–4). The library's main groups did not change, so existing totals stay the same.
- **Exercise knowledge**: new optional fields `pattern`, `mechanic` (compound / isolation), `unilateral`. Typical time per set is not stored: step 3 calculates it from the log.
- **Tags for the user's own exercises are suggested on the phone** from the exercise's name (`js/logic/knowledge.js`), and the user accepts or changes each one (Today card, or Settings → Exercises). Reason: works for any user and keeps personal data out of this public repository. Editing an old exercise without touching its muscles leaves it in the list. New exercises get their muscles filled in while the name is typed.
- **Library exercises**: the user can now override the muscles (stored in the overlay, with a reset).
- **Reps left (RIR)** replaces "How hard?": new optional set field `rir` (0, 1, 2, or 3 meaning 3 or more), asked once after each working set, on the rest and complete screens. Can be turned off (`askRir`). Not asked for timed exercises, cardio, warm-ups or sets to failure. Old `rpe` values are kept and still exported.
- **To failure**: new optional set field `toFailure`, offered on the last planned set (and in More options). The reps are entered next to the Done button. The planned reps come back afterwards, and next time starts from the last normal set.
- **Bar or machine weight**: new optional exercise field `baseKg`, *not* part of the logged weight. When set, the weight screen shows the total, e.g. "2 × 40 + 20 = 100 kg". Logged weights and volume don't change.
- **Label**: "per hand" for dumbbells, "per side" for everything else. Choosing Dumbbell for a new exercise now ticks "per hand" (before, it silently saved "not per hand").
- **CSV**: `rir` and `to_failure` columns added at the end.
- **Data**: only new optional fields; `schemaVersion` stays 1 and no migration is needed.

## v0.7.0: body map and new icon (2026-12-28)

- **Answers**: icon **D** (progress ring + dumbbell, night background); an extended session is about **105 min** (short: 75).
- **Drawing**: the male figure of `react-native-body-highlighter` 3.2.0 (MIT), copied to `vendor/` with path data unchanged. Its shapes are finer than its labels, so lats and abductors have their own shapes. The shoulder (front / side) and the trapezius (upper / mid back) are split with clip polygons in `js/logic/bodyshapes.js`.
- **Muscle map on Today**: fractional sets per region (main 1, ½, ¼), **last 7 days** by default because the user's cycle isn't tied to weekdays; switchable to this week. "This cycle" comes with step 3. The list "This week" below is unchanged (main muscles only).
- **Color steps** are absolute: 0, < 4, 4–6, 7–9, 10+ sets. No new targets were invented; goal ranges come with the optimiser (step 4). One blue ramp, checked for contrast in light and dark; every value is also in a list.
- **Taps pick the nearest muscle** within 15 px, because the shapes are thin and have gaps.
- **Also on**: exercise setup (small; tap for large), exercise form (tap muscles on the body), tag review, finish summary, past workouts.
- **Common typos** in exercise names (calve, thrush, squad) are understood by the tag suggestions.
- **Data**: no change. The map period is UI state in localStorage.

## v0.8.0: cycles and sessions (2026-12-28)

- **New store `plans`** (IndexedDB version 2 → 3, which only adds the store). A plan = one cycle: `{ id, name, sessions: [{ id, name, items: [{ exerciseId, sets, repMin?, repMax? }] }], cycles: [{ n, start, skipped }] }`. Included in backups and merged like other records. Sessions removed from a cycle get `deleted: true`, so old workouts keep their label.
- **Workouts link to the plan** with new optional fields `planId`, `sessionId`, `cycle` (number). Their exercise entries get optional `plannedSets`, `repMin`, `repMax`: a copy of the plan on that day, so editing the plan never changes the past.
- **Progress is calculated, not stored**: a session is done when a finished workout of this cycle with at least one working set belongs to it. Only the user's decisions are stored: when a cycle started and which sessions were skipped.
- **A new cycle starts** with the first session started after all are done or skipped, or by hand (⋯ in the cycle). Sessions can be done in any order.
- **"This cycle" counts every workout** since the cycle started, planned or not, plus older workouts the user links to it (⋯ in the workout → "Counts as session"). It is the default map period when a cycle is in use; "Still missing" = planned minus done.
- **Time estimates** use averages from the user's own log (medians, tried first, came out too short on real workouts, because they leave out the occasional long break): between two sets (per exercise when there is enough data), between exercises, before the first set and after the last. Pauses and sets added later are ignored; without enough data, defaults from the rest setting. Rounded to 5 minutes.
- **Sets planned in a session** are not remembered on the exercise (outside a cycle they still are). Weights still start from last time; suggestions come in step 5.
- **Optional**: without a cycle, Today and Workout are as before, plus one card that can be hidden (Settings → Cycles stays). With a cycle, "Start without the plan" is always there.
- **Personal cycles are imported, not shipped**: the user's first cycle is a private file for Settings → Import backup, because this repository is public. General goal templates come with step 4.
- **Data**: only new fields and a new store; `schemaVersion` stays 1, no migration.

## v0.9.0: goals and suggestions (2026-12-28)

- **Answers**: step 4 comes in two pull requests, 4a suggestions first, 4b session styles and supersets later. The gym has a hip abduction machine, cable face pull, chest-supported row, cable glute kickback and cable hip abduction: all added to the library. Muscles outside the main goal: moderate, about 6–10 sets per cycle, over two sessions where possible; main goal 10–16. Short session about 75 min, extended about 105.
- **Goals are optional.** Without one, there are no targets, no suggestions and no messages. Templates: posture + glutes, muscle gain, fat loss, general fitness. Each gives a muscle one of four priorities: main goal 10–16 sets per cycle, normal 6–10, light 4–6, no target.
- **Suggestions** come from a search in small steps (± sets, add, remove, replace) that weighs problems in the plan against the cost of changing it, so few changes win. At most 8; new exercises start at 3 sets. Same data, same result.
- **What it looks at**: sets below target (main goal counts more), a muscle trained in only one session, too many sets in one session, hard work for a muscle in neighbouring sessions, time over the limit (5 min tolerance), the same movement twice in a session.
- **Careful with the user's choices**: exercises for a main goal muscle are the last to go; a replacement must train mostly the same muscles; exercises done before are preferred; new ones go where they fit the session. More sets than the target is only a small problem, because they mostly come from helping muscles.
- **Every change shows its reason**, calculated by leaving that change out. The user picks which ones to apply. Less than one set below the target counts as reached.
- **Never suggest**: new optional exercise field `noSuggest` (also on library exercises). Own exercises whose muscles were never checked are not suggested.
- **Rest of the cycle**: when done + left ends more than one set below what was planned (or below the target, if the plan has more), Today offers to adjust the sessions left, with at most 4 changes. It never trims work for having too many sets. Not shown during a workout.
- **Adjustments are one-off**: stored on the current cycle as `cycles[].items = { sessionId: [item] }`. The next cycle is as planned. Editing the exercises of a session ends its adjustment.
- **Data**: only new optional fields (`goal`, `priorities`, `maxMinutes`, `cycles[].items`, `noSuggest`); `schemaVersion` stays 1, no migration.

## v0.10.0: supersets, shorter or longer today (2026-12-28)

- **Supersets** are pairs: new optional field `supersetGroup` on session items and workout entries; the two with the same value belong together. One whose partner is gone is a normal exercise again. Only for exercises that don't share muscles (product of the muscle weights at most ½ × ¼, never cardio).
- **During the workout** the app opens the partner after each set and starts the rest once both have done theirs, also with different numbers of sets. "Reps left" asks about the last set done. Supersets can be made in any workout, also without a cycle; this doesn't change the plan.
- **Time**: a superset saves the rests of the second exercise, measured from logged supersets once there are enough, else 75 s from one to the other. Setting up the second exercise is not counted as saved, so the estimate is on the careful side.
- **Shorter or longer today** (instead of a fixed style per session): the user says how much time there is, with short = 75 and long = 105 min marked. The plan never changes; the result is a one-off adjustment of the current cycle (`cycles[].items`, as in v0.9.0).
- **Shorter**: supersets first (can be switched off), then fewer sets or exercises, main goal muscles last. What is dropped moves to later sessions, unless the muscle still gets enough without it (with a goal: the top of its range). Later sessions only get exercises from today's session and stay within the time limit (105 min without one). What doesn't fit is shown.
- **Longer**: adds up to 4 changes for what the cycle is short of, today only. Without a goal, that is only what was planned and missed.
- **Proposed pairs** skip two heavy compound exercises in a row and rank two machines lower, because they are hard to keep free in a busy gym.
- **Making up for a skipped session** no longer shortens other sessions that were already over the time limit.
- **Data**: only the new optional field `supersetGroup`; `schemaVersion` stays 1, no migration.

## v0.11.0: progression, weight and rep suggestions (2026-12-29)

- **Answers**: weight and reps are filled in, with the reason in one line, and one tap goes back to last time's values. More weight when every planned set reached the top of the rep range and the user did not log 0 reps left (a missing "reps left" is unknown and doesn't block). Steps are the app's + / − steps, with an optional own step per exercise. Without progress: say so, and offer a last set to failure or a similar exercise. No lighter week.
- **Double progression**: top reached → one step more, reps back to the bottom. Not reached → same weight, one rep more than last time's average. Fewer sets than planned at that weight → the same again.
- **Which workout it compares with**: the last one, judged by the sets and rep range saved in it (a shortened workout by its shorter plan). One without a plan is judged by today's; without any plan it is 8–12, unless the reps were clearly different. When an exercise has two rep ranges in a cycle, the last workout in the same range counts. A range never done before gets an estimated weight.
- **Big steps** (5 → 7.5 kg): if the estimate (Epley) falls more than 2 reps below the range, more reps first. The bar or machine weight counts when it is known. No estimate for bodyweight and assisted exercises, because the body is not in the log.
- **Too heavy**: at least two sets below the range, twice in a row at the same weight → one step less (not asked for; can be ignored with one tap).
- **Sets to failure** never count as 0 reps left, but one that misses the top does block the increase.
- **No progress** means the last 3 workouts with the exercise, not 3 cycles: with an exercise in two sessions, 3 cycles would take too long to notice. "Similar exercise" replaces it in today's workout only.
- **Assistance stored as a positive number** (typed before v0.4) can't be told from added weight, so there is no suggestion after it until it is corrected or a new workout is logged.
- **Finish summary**: "Went up", more weight or more reps over the same number of sets than the time before.
- **Optional**: Settings → Workout → "Suggest weight and reps" switches it off.
- **Data**: only the new optional exercise field `stepKg` (in kg, also on library exercises) and the setting `suggestLoads`; `schemaVersion` stays 1, no migration. Suggestions are never stored.

## v0.12.0: execution figures, first batch (2026-12-29)

- **Answers**: a small ▶ button next to the body map opens the figure large in a sheet; nothing moves on the setup screen itself. Own exercises get a figure automatically, and Edit exercise can choose another one or none. About 6 figures first, the user judges the look on the phone, the rest (~30 in total) comes in a second pull request. 2–3 short tips each, no list of mistakes.
- **First six**: bench press, lat pulldown, barbell squat, Romanian deadlift, biceps curl, lateral raise (front view). Dumbbells or barbell are drawn to match the exercise.
- **Points and angles**: feet, hips and hands on a path are given as points and the knees and elbows are calculated; joints that turn (curl, lateral raise) are angles. With angles alone, feet and hands would slide.
- **Muscles on the figure** have the colours of the body map and come from the exercise's own muscle weights, so the two always agree.
- **Automatic choice** needs the whole name to fit, plus the equipment, and the movement if one is set. Movement and equipment alone are never enough: incline and flat press share both. No figure is better than a wrong one.
- **Tempo**: lifting 1.2 s, lowering 2.4 s, a short stop at both ends.
- **Reduced motion** (phone setting): start and end side by side, no animation.
- **Also reachable** from the muscles sheet, so it works between sets and in past workouts.
- **Data**: only the new optional exercise field `figure` (a figure id or `none`, also on library exercises); `schemaVersion` stays 1, no migration. Figure ids never change.

## v1.0.0: charts, readiness, pain, posture check (2026-12-29)

- **Answers**: the other execution figures are postponed. "Do whatever is needed" for a v1 the user can test for a week, with a short developer note per day. Everything left in step 7 is therefore built, small and optional.
- **Automatic backup** is not part of v1.0: it needs a script in the user's own Google account and can't be tested without it. It comes after the test week.
- **Progress** is a second view of History, not a sixth tab. Per exercise: estimated max (Epley, on the total load when the bar or machine weight is known), least assistance, added weight, reps, longest hold or minutes, whichever fits. Unfinished workouts are left out.
- **Sets per week or cycle**: all muscles count working sets, one muscle counts 1 / ½ / ¼. A cycle also counts workouts without the plan, like the muscle map.
- **Weight**: single values as dots, the average of the last 7 days as the line, because single days say little.
- **Charts** are own SVG in one colour, no library. Touching one shows the value above it; the same numbers are on the screen as a list.
- **Readiness** (sleep, energy, soreness, 1–3) is asked until the first set and can be closed or switched off. It is only recorded; it doesn't change any suggestion.
- **Pain** can be a joint or a muscle, with side and strength, linked to an exercise. The next time that exercise is opened, the app shows it. No advice beyond "stop when it is sharp, see a doctor if it stays".
- **Posture check**: head to the wall in cm, and whether the arms touch it, about once a month. A quiet label on Body, no reminder elsewhere.
- **Finish summary** has a "💡 How did the app do today?" button in developer mode.
- **Data**: new optional fields `workout.readiness`, `workout.pains`, `body.measurements.headWallCm`, `body.measurements.armsWall`, setting `askReadiness`; two new columns at the end of the body CSV. `schemaVersion` stays 1, no migration.

## v1.1.0: notes from the test week (2026-12-29)

- **Built**: all 11 notes in `NOTES-HANDOFF.md`, in one pull request (user's choice).
- **Today, simplified**: from two mock-ups the user chose the list beside the map, with a bigger map and a smaller list. Order: cycle card with the next session and Start, one folded "To do" card, one muscle card.
- **To do** holds the backup reminder (on the other tabs it stays a banner), exercises done early, a cycle that ends short, no goal, muscles to check, and building a cycle. Messages about updates stay banners.
- **Muscle card**: one period switch for map and list. The cycle is compared with its plan (19 regions, helping muscles count), 7 days and the week with the weekly targets (13 groups, main muscles only, as decided on 2026-12-19). The short list has the 6 muscles that miss most, in whole sets; "Show all muscles" has every exact number. The "Done so far / Still missing" switch is gone: the list shows what is missing, and a tapped muscle shows what is coming up.
- **Sessions of the cycle** are letters in a row; details, skip and undo open with a tap. Shorter or longer, without the plan, and fewer or more sessions are behind "Other ways to train today".
- **Merging exercises**: old sets keep their `exerciseId`; the target is looked up when calculating (`trainingLog()`), and those copies are never saved. Plan items move to the target and keep the original in `mergedFrom`, so a merge can be undone. All records of a merge are saved together or not at all.
- **Done early**: only exercises added outside the plan count, and only the sets really done. When several sessions plan the exercise, the latest one gives way first. Nothing changes until the user taps. A session left empty is skipped.
- **Fewer or more sessions**: only this cycle. With a goal the most useful exercises are placed first; without one, the plan's order. The limit is the cycle's own maximum time, or 105 min. The screen shows what is left out and which muscles end up shorter.
- **Where did you feel it**: strong or some per muscle, plus what stopped the set. The offer to change muscle weights needs 3 of the last 4 answers: often strong → at least ½, often some → at least ¼, a main muscle hardly ever felt → ½, but one main muscle always stays. "Not now" hides it until the next answer.
- **Cardio** has its own card on top of every workout, before the warm-up.
- **Reps left** becomes a small badge once chosen; tapping it opens the choices again.
- **Data**: new optional fields `exercise.mergedInto`, plan item `mergedFrom`, `plan.cycles[].fit`, `workout.exercises[].felt`; `schemaVersion` stays 1, no migration. Export a backup before updating all the same.

## v1.1.1: muscles in the exercise list (2026-12-29)

- **Settings → Manage exercises** shows a small body map per exercise and every muscle with its share: 1, ½ or ¼ (user's request). Opening one of the app's own exercises shows its large map straight away instead of behind a tap.

## v1.1.2: filter and order the exercise list (2026-12-29)

- **Filters**: muscle (the 19 regions, or cardio), equipment, and all / done before / never done / created by me; they combine with the search. Choosing a muscle also finds exercises where it only helps, main ones first.
- **Order**: name, main muscle (with headings), last done, most done (number of workouts).
- The choices stay while the app is open and are not stored.

## v1.2.0: notes of 2026-12-30

- **Answers**: the user accepted all four proposals. Body map colours show the share of the target; "planned" is the original session; the suggested values are saved.
- **Sets**: "− set" and "＋ set" sit under the set dots on the Sets and Rest screens (replacing the stepper in More options). Never below the sets already done.
- **Today's map**: 0, under 50 %, 50 %+, 75 %+, target reached; purple for trained without a target. "This cycle" compares each region with its plan. "7 days" and "This week" compare each muscle group with its weekly target (main muscles only, as decided on 2026-12-19), so all regions of a group share a colour and tapping one shows the group. Other maps still show numbers of sets.
- **Vs plan**: past workouts and the finish summary. Planned is the session as saved in the cycle when the workout started, so "Shorter or longer" and "done early" show as less. Older workouts only know the exercises left in them.
- **Followed suggestion**: rule 1 now has one exception. Saved per exercise when the first working set is logged: weight, reps and kind. Suggestions don't use it yet; that needs a few weeks of data.
- **Exercise order**: unchanged (cardio first, then the session's order, else the order of adding).
- **openGym** (github.com/DuarteSantos8/openGym): ideas only. The code is AGPL-3.0 and the exercise media belong to Gym visual. Ideas for later: one-tap backup exercise, plate calculator, import from Strong or Hevy, a recovery view.
- **Data**: new optional fields `workout.planned`, `workout.exercises[].suggested`; `schemaVersion` stays 1, no migration. Export a backup before updating all the same.

## v1.3.0: execution figures redrawn and completed (2026-12-31)

- **Answers**: the user wanted a much more polished look with inspiration from openGym, approved the new style on the first six, and asked for all the rest.
- **Own drawings only**: openGym's animations belong to Gym visual, whose notice forbids using them as a basis for new ones. They were not opened.
- **Style**: body contours, separated muscles (worked ones in the body map colours), light shading, solid equipment, a dotted path with an arrow where the lifting ends, and "Lift / Lower slowly / Hold" under the picture.
- **35 figures**. Arms or thighs coming towards the viewer are drawn shorter; flies and seated hip work use the front view, the rear delt machine a back view.
- **Data**: nothing new. Figures still come from the exercise's name and equipment, or the choice in Edit exercise.

## v1.3.1: pictures in the session lists (2026-12-31)

- **Request**: the picture of each exercise next to it in the lists of what to do in a session.
- **Layout** (user's choice): name, sets × reps under it, picture on the right.
- **Where**: the workout's exercise list, the session preview on Today, and editing a session. A still of the figure halfway through a rep; tapping it plays it. Without a figure: the muscle map; cardio: 🏃.

## v1.4.0: new Workout tab (2026-12-31)

- **Answers**: from two mock-ups the user chose one exercise per row, with a start button that is more subtle than before.
- **Card**: name, sets × reps, dots and an outlined "▶ Start / Continue" on the left, a large picture on the right, ⋯ in the corner. Tapping the card starts it; tapping the picture plays the movement. The current exercise has a blue outline, finished ones are faded.
- **Above the list**: one row of small buttons (Muscles, Cardio, Warm-up, Feel) replaces the muscle card, the two dashed buttons and the readiness card. What has been added shows as its own card. The title is the session's name.
- **Pictures** are bigger in the session preview and editor too.

## v1.4.1: only the exercise cards are new (2026-12-31)

- **Request**: everything above the exercises as before (title, readiness card, muscle card, cardio, warm-up). The row of small buttons from v1.4.0 is removed; the large exercise cards stay.
