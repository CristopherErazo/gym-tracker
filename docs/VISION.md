# Gym Tracker: Vision

> Originally the handoff document from the planning conversation. Section 0 and the interview in section 11 are done (answers in `docs/DECISIONS.md`). Keep this file as the long-term reference and update it when the vision changes.

This document hands the project over from a planning conversation to the Claude Code session that will build it. It holds the full picture: what the app is for, what has been decided and why, the free resources found so far, the long-term roadmap, and the exact scope of the first version.

---

## 0. Instructions for the next session (read first)

Do these steps in order:

1. **Read this whole file** before doing anything else.
2. **Interview the user** using the questions in section 11. Ask them a few at a time, conversationally. Add any other questions that come up while reading. Do not start coding until every point that affects v1 is clear. If an answer contradicts a decision below, flag it and agree a resolution with the user.
3. **Save the outcome to the repository:**
   - Move this file to `docs/VISION.md`. Keep it as the long-term reference and update it when the vision changes.
   - Create `docs/DECISIONS.md` with the interview answers and every decision made, each one dated, with a one-line reason.
   - Create `CLAUDE.md` in the repository root, as `/init` would, but based on this document and the interview rather than on existing code, since there is none yet. It must be short and durable. Include: what the app is, the architecture in a few lines, the data rules from section 5 (non-negotiable), coding conventions, how to run and test locally, the release checklist from section 9, and pointers to `docs/VISION.md` and `docs/DECISIONS.md`. It must not contain long specs that will go out of date.
   - Commit these files before writing any app code.
4. **Build v1** as specified in section 8. Propose a short build plan first, then implement.
5. **Publish:** merge to `main` (ask the user whether they prefer direct pushes or pull requests). Remind the user to enable GitHub Pages (Settings → Pages → deploy from `main`, root folder) and to install the app on their phone's home screen.

The user mostly works from their phone. Keep messages short and give clear, tappable steps for anything they have to do on GitHub.

---

## 1. Context and goals

- The user has recently started going to the gym. They use the gym's machines and also do free-weight and bodyweight exercises.
- They are based in Italy (Europe/Rome timezone). Units are metric (kg).
- **Their phone is Android** (assume Chrome unless the interview says otherwise). Android is the main target; iPhone only needs to work well enough for a friend.
- They do not want to pay for an app or subscription. They also want the app to keep working without depending on Claude at runtime.
- The app has two jobs:
  1. **Secretary:** tells them what to train next, which muscle groups they are neglecting, and what weights to use, so they don't have to keep track of it themselves.
  2. **Logbook:** records as much useful input as possible (exercises, sets, weights, reps, body weight, measurements, notes), so that once enough data exists it can be analyzed to improve their training.
- It must be simple, robust and quick to use in the gym. Logging a set should take seconds.
- A friend may also want to use it on their own phone (see section 7).

---

## 2. Options considered and rejected

Kept here so they are not re-proposed without reason.

- **Paid apps.** Rejected because of cost. They are still a useful reference for ideas about features and screen design:
  - *Fitbod* generates each workout from the user's equipment, history and per-muscle recovery, and shows a recovery score for each muscle. This is closest to the "secretary" idea.
  - *Hevy* is a fast logger with a weekly "sets per muscle group" view on a body diagram, plus body weight and measurement tracking. This is a good model for the logging experience.
- **Free apps.**
  - *wger* is free, open-source (AGPL) and self-hostable, with iOS and Android apps, routines with automatic weight progression, and body weight tracking. It's a reasonable fallback if this project is abandoned.
  - *FitNotes* is free and Android-only, with CSV export and Google Drive or Dropbox backups. It's a logbook only, with no planning. Since the user is on Android, it's a valid fallback logger.
- **A Claude artifact with a hosted database.** Rejected because it depends on Claude at runtime.
- **Google Sheets plus Google Forms only.** Logging through a form is too slow between sets, and the secretary logic would be limited to what spreadsheet formulas can do. It's kept as a later sync and backup target instead (see section 10, phase 4).

---

## 3. Chosen architecture

- **Type:** a Progressive Web App (PWA), meaning one static website that installs to the phone's home screen and works offline.
- **Stack:** plain HTML, CSS and JavaScript. No framework, no build step, no backend, no npm dependencies at runtime. Any third-party code is copied into the repository (vendored), never loaded from a CDN, so the app works offline.
- **Hosting:** GitHub Pages from a **public** repository (Pages for private repositories needs a paid GitHub plan). The app's address will be `https://<username>.github.io/<repo>/`.
- **Offline:** a service worker (`sw.js`) caches every app file. **Its cache version must change on every release**, otherwise phones keep running the old version.
- **Development workflow:**
  - Main route: Claude Code cloud sessions from the Claude mobile app, working on this GitHub repository.
  - Optional: the user can clone the repository locally (GitHub Desktop plus VS Code) and push changes themselves.
  - Quick edits: `github.dev` (press `.` on the repository page) or the GitHub web editor.
- **Local testing:** run `python3 -m http.server` in the repository root and open `http://localhost:8000`. From a phone on the same Wi-Fi network, use the computer's IP address instead of `localhost`.

### Target file structure

```
gym-tracker/
├── index.html
├── app.js              ← may be split into modules under js/ as it grows
├── styles.css
├── sw.js               ← offline cache; bump the version on each release
├── manifest.json       ← makes the app installable
├── icons/
├── data/
│   └── exercises.json  ← exercise library (static, part of the app)
├── images/             ← later: machine photos, placards, exercise images
│   ├── machines/
│   └── exercises/
├── vendor/             ← later: third-party code, copied in
├── docs/
│   ├── VISION.md       ← this file
│   └── DECISIONS.md
└── CLAUDE.md
```

---

## 4. Where data lives

The data comes in two kinds, stored in two places.

| Kind | Examples | Where | Backed up by |
|---|---|---|---|
| App data (static) | Code, the exercise library, machine photos | GitHub repository | Git history |
| Personal data | Workouts, sets, body weight, settings, notes, custom exercises | **IndexedDB on the user's phone** | Manual export now; Google sync later |

Personal data never leaves the phone in v1. GitHub never sees it.

### Storage nuances that the design must handle

These must also be explained to the user.

- Browser storage belongs to the site's origin (`<username>.github.io`), not to the repository path.
- **On Android with Chrome (the user's setup):**
  - Install through Chrome's menu → "Install app" or "Add to home screen".
  - The installed app shares storage with Chrome tabs on the same origin, so data logged in a tab is visible in the installed app too. Still, always log from the installed app.
  - **Clearing Chrome's data** (Android Settings → Apps → Chrome → Storage) or the site's data **wipes everything**.
  - Whether uninstalling the app deletes its data can vary. Always export before uninstalling or reinstalling.
  - Renaming the repository changes the app's address, so the installed app has to be reinstalled. The data usually stays on the same origin, but **export first anyway**. Changing the GitHub username or moving to a custom domain changes the origin, which means starting empty: export, then import.
- **On iPhone (relevant for friends):** an app installed to the home screen has its own storage, separate from Safari tabs, and deleting the home-screen icon deletes its data.
- Browsers can delete site data when the phone runs low on storage. Call `navigator.storage.persist()` and show in Settings whether it was granted. Chrome usually grants it to installed apps.
- **No automatic sync in v1.** If the phone is lost, everything since the last export is lost. Hence:
  - **Export JSON:** a complete backup that can be imported again with one tap. Use the Web Share API with files (well supported in Chrome on Android) so the user can send it straight to Google Drive; fall back to a normal download.
  - **Export CSV:** for analysis in a spreadsheet, or by Claude.
  - **Reminder:** a visible banner when the last export is more than 7 days old.
- **Import must merge, not replace:** match records by ID, and when the same record exists in both, keep the version with the newer `updatedAt`.

---

## 5. Data rules (non-negotiable; copy into CLAUDE.md)

1. **Keep the log separate from its interpretation.** The stored log contains only facts: what was done, when, with what weight and how many reps. Suggestions, statistics, recovery estimates and weekly totals are always *calculated* from the log, never stored as the truth. Changing the secretary's logic must never require a data change, and the new logic applies to the whole history immediately.
2. **Every record has a `id` (a UUID) and an `updatedAt` timestamp.** That makes merging, syncing and importing safe to repeat without creating duplicates.
3. **The database stores a `schemaVersion`.** When the app finds data older than its own format, it first saves an automatic backup (a JSON copy kept in IndexedDB), then runs migrations in order. If the app finds data in a **newer** format than it knows, it must refuse to write and show a message saying the app needs updating.
4. **Never change what an existing field means.** If a meaning needs to change, add a new field. Changing a meaning silently corrupts the history while every number still looks valid.
5. **Only add fields; don't remove them.** New fields are optional, and old records without them count as unknown. A removed feature stops displaying its data but never deletes it.
6. **Exercise IDs never change.** Renaming an exercise is safe because history refers to its ID. Exercises the user stops using are archived (`archived: true`), never deleted. Splitting or merging exercises requires an explicit migration that maps the old entries.
7. **Conventions for logging weight:**
   - Weight is always in kg.
   - Dumbbells: weight per hand (2 × 20 kg is logged as 20).
   - Assisted exercises (assisted pull-ups, dips): the assistance is logged as a negative weight, so less assistance shows as progress.
   - Machine weights are only comparable on the same machine. Never compare or add up loads across machines.
   - Bodyweight exercises: kg = 0, or the added load. Body weight is available separately if it's ever needed.
8. **Dates and times** are stored as ISO 8601 strings with the timezone offset.

### v1 data model (starting point; refine in the interview)

```js
// meta
{ schemaVersion: 1, lastExportAt: "...", persistGranted: true }

// settings
{ id, updatedAt, availableEquipment: [...], restTimerSec: 90,
  units: "kg", weekStartsOn: 1 /* Monday */ }

// exercise (library entries live in data/exercises.json;
// the user's own exercises live in IndexedDB with the same shape)
{ id, updatedAt, name, type /* machine|dumbbell|barbell|cable|bodyweight|other */,
  primaryMuscles: [...], secondaryMuscles: [...],
  notes /* e.g. "seat 4" */, source /* "library"|"user" */, archived: false }

// workout
{ id, updatedAt, start, end, notes,
  sets: [ { id, exerciseId, kg, reps, warmup: false,
            rpe /* optional, 1–10 */, note, at /* timestamp */ } ] }

// body
{ id, updatedAt, date, kg, measurements /* optional: { waistCm, bodyFatPct, ... } */ }
```

The order in which exercises are done is recorded implicitly through the `at` timestamp of each set. Don't add a separate order field unless it becomes necessary.

### Muscle groups (fixed list for v1)

`chest, upper_back, lats, lower_back, shoulders, biceps, triceps, forearms, quads, hamstrings, glutes, calves, core`

Changing this list later requires a migration. Confirm it with the user in the interview. Also plan a mapping from these names to the muscle names used by free-exercise-db and the body map (section 6).

---

## 6. Free resources found (check licenses before copying anything)

| Resource | What it gives | License / notes | Planned use |
|---|---|---|---|
| **free-exercise-db** (`github.com/yuhonas/free-exercise-db`) | More than 800 exercises in JSON. Each has `primaryMuscles`, `secondaryMuscles`, `equipment`, `level`, `mechanic`, instructions, and **2 images (start and end positions)**. Images are reachable at `https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises/<path>`. | Unlicense (public domain) | Seed `data/exercises.json`. In phase 3, copy the images of the exercises the user actually does into `images/exercises/`. Don't hotlink. |
| **body-highlighter** (`github.com/lahaxearnaud/body-highlighter`) | A muscle map that works with any framework and has no runtime dependencies: essentially one SVG plus helper functions. Front and back views. | A fork of react-body-highlighter (MIT, whose SVG shapes come from react-native-body-highlighter). **Check the fork's license file before copying.** | Phase 3 body avatar: highlight the muscles each exercise targets, plus a weekly heat map of volume per muscle. Copy into `vendor/`. |
| **react-body-highlighter / react-native-body-highlighter** | The original SVG shapes for the muscle map. | MIT | Fallback source for the SVG shapes if the fork is unsuitable. Plain JavaScript only, no React. |
| **wger** (`github.com/wger-project/wger`, `wger.de`) | An open exercise database (around 845 exercises with muscles, equipment and images), a REST API, and the whole open-source app. | Code is AGPL. **Each exercise or image has its own license; check it.** | Optional extra source of exercises or images. A good place to look for ideas. |
| **RepDB exercise-dataset** (`github.com/RepDB/exercise-dataset`) | A free tier of 250 exercises with 512-pixel WebP illustrations, muscles and equipment. | Free for in-app use **with attribution**. Paid tiers exist. | Alternative image source if free-exercise-db images aren't good enough. |
| **The user's own photos** | Photos of each machine and of its instruction placard, which usually shows the start and end positions and the exercise name. | The user's own photos. The placard diagrams belong to the manufacturer, which is fine for personal use. | Phase 3: store in `images/machines/`. Claude can identify the exercise, tag muscles and crop the placard from these photos. |
| **Google Apps Script** | A free script running in the user's own Google account, which can append rows to a Sheet and write a JSON backup to Drive. | Free, with daily usage limits far beyond what a gym log needs. | Phase 4 sync and backup. |
| **GitHub Pages, GitHub Desktop, VS Code, github.dev** | Hosting and tools for editing. | Free | Hosting and maintenance. |

---

## 7. Use by friends

- Anyone opening the app's link gets their own empty app. Personal data is stored per phone, so it is private and separate by design.
- Shared between users: the code, the exercise library and the machine photos (a good fit if they use the same gym).
- Needed for this: a "my equipment" setting in Settings, so each person sees only the machines their gym has, plus custom exercises stored per user. Both are already part of v1.
- For Google sync (phase 4), each person sets up their **own** Apps Script deployment in their own Google account. Never share one: logs would mix, and each could read the other's data.
- Updates reach everyone, including migrations and bugs. That is one more reason to test migrations on a real export first. A friend who wants independence can fork the repository.

---

## 8. v1: the minimal version to build now

### Purpose

A fast, reliable logger that works **without a predefined plan**, plus the passive half of the secretary: showing what has been trained this week. The first week of use doubles as the **discovery week** (section 10, phase 1), so the logging data itself becomes the input for the plan.

### Screens (designed for a phone, bottom navigation)

1. **Today**
   - Sets per muscle group this week, against a placeholder target (configurable, default 10).
   - Days since each muscle group was last trained. Visual states: recently trained (within 48 hours) / behind target / target met.
   - Big "Start workout" button; "Resume workout" if one is in progress.
   - Backup reminder banner when needed.
2. **Workout (in progress)**
   - Add an exercise: search the library and the user's own exercises, filter by muscle group, and show only equipment the user has. A **quick-add** form for a new exercise (name, type, main muscles, optional secondary muscles, optional note) that takes about 15 seconds.
   - Per exercise: show the previous session's sets ("Last time: 45 × 10, 10, 9") and the exercise's note (e.g. seat setting).
   - Log a set: kg and reps pre-filled from the matching set last time, adjustable with large +/− buttons, warm-up toggle, optional RPE, one tap to confirm.
   - Edit or delete a set. Reorder exercises.
   - Rest timer: starts automatically after confirming a set, with a configurable default. Always calculate the remaining time from timestamps, because background tabs get slowed down. On Android:
     - Use `navigator.vibrate()` when the rest ends.
     - Offer the Screen Wake Lock API (a "keep screen on during workout" toggle), so the timer stays visible and accurate.
     - Optional: a notification through the service worker when rest ends. Ask for permission only when the user enables it.
     - iPhone lacks vibration and stops timers in the background, so fall back gracefully there.
   - Notes on the workout and on each exercise. "Finish workout" shows a short summary.
   - The workout in progress is saved to IndexedDB after every change, so it survives the app being closed or the phone restarting.
3. **History**
   - A list of past workouts, newest first: date, duration, muscle groups, total sets.
   - Tap to view or edit. Delete with a confirmation step.
4. **Body**
   - Log body weight (defaults to today's date) and optional measurements. A simple list with the change since the previous entry.
5. **Settings**
   - Equipment the gym has (checkboxes by category and type).
   - Weekly set target per muscle group (one default applied to all, adjustable per group).
   - Default rest timer length.
   - Export JSON, import JSON (merging, with a preview of what will change), export CSV (one row per set, plus a separate body CSV).
   - Whether persistent storage was granted, date of the last export, app version.
   - Manage exercises: edit, archive, unarchive.

### Exercise library seed

Create `data/exercises.json` with about 30 common gym exercises, ideally taken from free-exercise-db and mapped to the muscle list above. Cover chest, back, shoulders, arms, legs and core across machines, dumbbells, barbells, cables and bodyweight. Examples: chest press machine, dumbbell bench press, incline dumbbell press, pec deck, lat pulldown, seated cable row, machine row, dumbbell row, pull-up / assisted pull-up, shoulder press machine, dumbbell shoulder press, lateral raise, rear delt fly, bicep curl (dumbbell, cable), triceps pushdown, overhead triceps extension, leg press, leg extension, lying/seated leg curl, goblet squat, Romanian deadlift (dumbbell), hip thrust / glute machine, calf raise (machine), back extension, plank, cable crunch, hanging knee raise. Library entries are read-only in the app. The user can add their own exercises.

### Non-goals for v1

- Workout suggestions
- Weight increases (progressive overload)
- A training plan or split
- Photos and images
- The body avatar
- Charts
- Google sync or backup to the cloud
- User accounts
- Multiple languages (unless the interview decides otherwise)

### Acceptance criteria

- Installs from Chrome on Android (the main target) and works fully offline after the first load. Also check that it installs and works on iPhone Safari, for friends.
- A complete workout (5 exercises, 3 sets each, with one new exercise added mid-session) can be logged quickly, without typing for repeated sets.
- No data is lost when the app is closed mid-workout or the phone restarts.
- Export, then clearing the data, then import restores everything. Importing the same file twice creates no duplicates.
- Weekly totals per muscle group on Today are correct (main muscles count 1 set; secondary muscles can count 0.5, confirm in the interview; warm-up sets don't count).
- After a release with a new service-worker version, the phone picks up the update (show a "New version available, tap to reload" prompt).
- Works in light and dark mode. Large tap targets, usable with one hand.

### Testing

- Keep the data and logic functions (weekly totals, migrations, CSV export, import merging) in pure JavaScript modules without access to the page, and test them with Node's built-in `node:test` runner (`node --test`), so no dependencies are needed. Describe this in CLAUDE.md.
- Manual test checklist in `docs/TESTING.md`: install, offline use, a full workout, the export–import round trip, update prompt.

---

## 9. Release checklist (copy into CLAUDE.md)

1. Bump the cache version in `sw.js` (and the app version shown in Settings).
2. If the data format changed: increase `schemaVersion`, add a migration, test it on a real export from the user, and confirm the automatic backup made before migrating works.
3. Run `node --test` and go through `docs/TESTING.md`.
4. Merge to `main`. GitHub Pages publishes within about a minute.
5. On the phone: open the app, accept the update prompt, check the data is intact.

---

## 10. Roadmap (big picture; order can change)

### Phase 1: Discovery week (right after v1)

- The user trains for about a week the way they planned, or follows a written plan from their gym (a *scheda*, common in Italian gyms), and logs everything, adding exercises as they go.
- Then they export and share the data together with their preferences ("I hate the leg press", "I want bigger shoulders").
- Claude produces:
  - A cleaned-up exercise list: duplicates merged, names standardized, muscle tags checked.
  - A proposed split: which muscle groups to train together.
  - The order of exercises within each session: big multi-joint exercises first, then machines, then isolation exercises.
  - Weekly set targets per muscle group.
  - The rules for the secretary.
- The user reviews it, and the result is saved in `docs/DECISIONS.md` and the app's data.

### Phase 2: The active secretary

- Store the plan as data: a split or rotation, the exercises available per muscle group, and the preferred order. The plan lives with the settings, not in the log.
- **Today's workout suggestion:**
  - Muscles trained in the last 48 hours (configurable) count as recovering.
  - Of the remaining muscle groups, prioritize the ones furthest behind their weekly target, respecting the split.
  - Choose exercises from the equipment available, in the preferred order.
  - The session length setting caps the number of exercises.
- **Weight progression** (double progression): each exercise has a rep range (e.g. 8–12). If every working set reached the top of the range last time, suggest the next weight step (smallest dumbbell step, machine stack step, or 2.5 kg); otherwise keep the weight and aim for more reps. The weight steps come from the equipment settings.
- **"Swap exercise":** offers alternatives that hit the same main muscles with available equipment (for when a machine is taken).
- **"Missed in the last 14 days":** a list of neglected muscle groups.
- All of this is calculated from the log (data rule 1), so changing the rules never needs a migration.

### Phase 3: Visuals

- **Body avatar** (body-highlighter): on each exercise, main muscles shaded dark and secondary ones light; on Today, a weekly heat map.
- **Exercise images** from free-exercise-db (start and end positions), copied into `images/exercises/`.
- **Machine photos** taken by the user plus cropped placard diagrams in `images/machines/`. Claude can process photos the user sends: identify the exercise, assign muscle tags, crop the placard, and resize images to about 200 KB.
- **Charts** (with a library copied into `vendor/`): progress per exercise (best set, estimated one-rep max, volume), body weight trend, weekly sets per muscle group. Remember that machine weights are only comparable on the same machine.
- Optionally, photos taken in the app (camera input, compressed, stored in IndexedDB as blobs). This is less robust than the repository, and backups get bigger.

### Phase 4: Google backup and sync

- **Recommended: Google Apps Script.**
  - The user creates a Google Sheet, opens Extensions → Apps Script, pastes the provided script, deploys it as a web app, and pastes the deployment address plus a secret key into the app's settings.
  - The app keeps IndexedDB as its main storage (offline first). A queue of unsent changes is sent when the phone is online; send `POST` requests with `Content-Type: text/plain` to avoid browser cross-origin (CORS) preflight requests.
  - The script **inserts or updates rows by ID** (one row per set, a body tab), matches columns by header name (new fields become new columns at the end), and keeps a full JSON backup file in Drive.
  - Restore: on a new phone, enter the address and key, and everything is downloaded.
  - Show the sync status ("Synced" / "N changes pending").
  - The address plus secret key act as a password and must be treated as one.
- **Alternative: the Google Drive API with OAuth** (a Google Identity Services token client, limited to app-created files). It needs a Google Cloud project, shows an "unverified app" warning, and access tokens last about an hour. Sign-in pop-ups are unreliable inside apps installed to an iPhone home screen. Use only if Apps Script proves insufficient.
- Each user (including friends) uses their own deployment.

### Phase 5: Analysis and adjustments

- Periodically, the user exports the data, or Claude reads the Google Sheet, and Claude analyzes it: plateaus, volume balance, consistency, the effect of changes, body weight trend.
- The plan, targets and rules are adjusted, and every change is recorded in `docs/DECISIONS.md`.
- Possible features: deload suggestions, tracking personal records, a weekly summary screen.

### Ideas parked for later (not committed)

Supersets, cardio logging, tempo, progress photos, Apple Health / Health Connect (not reachable from a PWA; would need a native app), multiple languages, a share card for workouts.

---

## 11. Interview: questions to ask before building

Ask these, plus any others that arise. Record the answers in `docs/DECISIONS.md`.

**About the user**

1. *(Answered: Android.)* Confirm the browser is Chrome, and the rough Android version and phone model.
2. Main goal: building muscle, strength, general fitness, losing fat, or a mix?
3. Training days per week, and usual session length?
4. Any injuries, pain or movements to avoid?
5. Did the gym give them a written plan (a *scheda*)? If so, ask for a photo to seed the exercises and their order.
6. App language: English or Italian?

**About v1 behavior**

7. Is the muscle group list in section 5 right? Should anything be merged or split (e.g. separate front, side and rear shoulders)?
8. Should secondary muscles count as half a set in weekly totals, or not at all?
9. Placeholder weekly set target (default 10 per muscle group)?
10. Default rest time (default 90 seconds)? Vibration or sound?
11. Log RPE (how hard each set felt, 1–10), or leave it out for now?
12. Which body measurements to track besides weight (waist, body fat percentage, arms, others)?
13. What equipment does the gym have? A rough list is enough; machines can be added as they go.
14. Is the starting exercise list of about 30 entries fine, or should it be adjusted now?

**About the workflow**

15. GitHub username and repository name (to confirm the app's address)?
16. Push straight to `main`, or work through pull requests the user approves?
17. Will a friend use it soon? (Affects how much to emphasize the equipment settings early.)
18. Anything in this document they disagree with, or want added?

---

## 12. Notes on working with this user

- They work mostly from their phone. Give short, numbered steps for anything they have to do on GitHub. Mention that the mobile GitHub site may hide Settings, and that switching the browser to "Desktop site" helps.
- They like to understand the technical reasons behind decisions. Explain them briefly when relevant, without lecturing.
- They want to start small and add complexity over time. Keep each version shippable and protect the data rules above all.
- Before any change to the data format, remind them to export a backup.
