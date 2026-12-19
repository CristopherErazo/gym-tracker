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
