# Handoff: notes from the v1.0.0 test (export of 2026-12-29, 11 notes)

Status: **built in v1.1.0, except item 9** (Today, simplified [4cfed8b7]): the user has been sent two mock-ups and chooses first.
Both have the cycle card on top, one "To do" card, and one muscle card with a single period switch, most missing first.
A: large map with the list under it, including days since. B: small map beside the list, shorter.
Handled notes: b7d5be99, 8c9c8092, 03b0941d, 9bb73971, d548e9ca, 826135a7, 675ad628, 1b729e2b, 25637a1d, 8751afff.
The user attaches their notes export and latest backup; never commit either (public repo).

Facts found in the user's backup (no personal data copied here):
- Their cycle has **no goal set**, so the optimiser has no targets and makes no suggestions. That explains note 8751afff
  (they think the app picked the exercises; the cycle was the personal starting cycle handed over in v0.8.0).
- Today they did two exercises that are planned in a later session (E) as extras in session A; E still lists them (note 826135a7).
  That's the current design (v0.9.0: "never trims work for having too many sets").

## Plan, quick fixes first (note ids in brackets)

1. **Way back to the workout** [b7d5be99]: on any other tab during a workout, show a slim bar or pill:
   "▶ Back to workout · <exercise> · rest 0:45". One tap returns to the exact exercise screen.
2. **Reps left, collapsed** [8c9c8092]: once 0/1/2/3+ is chosen, the chips collapse into a small badge
   ("2 left ✎") that can be tapped to change it. Clearer labels.
3. **Cardio block first** [03b0941d]: a "🏃 Cardio" card at the top of every workout, *before* 🔥 Warm-up, also in cycle sessions.
   It picks a cardio machine (treadmill, bike, elliptical, rower) and logs the existing cardio entry.
   Order on the workout screen: Cardio → Warm-up → exercises → Stretching. Add a Cardio chip to the add-exercise list.
4. **Merge two exercises** [9bb73971]: the user's two rear-delt fly variants are the same exercise.
   Generic feature: Edit exercise → "Merge into…" another exercise. The merged one gets `archived: true` and a new optional
   field `mergedInto: <id>`. History, progress, suggestions, coverage and plans treat it as the target exercise (resolve the id
   when reading); plan items pointing to it are rewritten to the target. Old sets keep their `exerciseId` (facts unchanged).
   Data rule 6: merges need an explicit, documented step; remind the user to export a backup first. Must be undoable (unmerge).
5. **Clearer last time / suggestion / plan** [d548e9ca], on the setup screen: one compact block instead of separate pieces:
   a small table "Last time · Today" per set (weight × reps, reps left), the plan target ("3 × 8–12") as a header,
   the suggestion highlighted with its one-line reason, and "Use last time" as a small link.
6. **Done early, later session shrinks** [826135a7]: user's answer: **suggest, user confirms**.
   When a workout in the current cycle includes exercises planned in a session not yet done, Today (and the finish summary)
   offers "Already done today: remove from E?" (or fewer sets). Accepting stores a one-off adjustment (`cycles[].items`,
   as in v0.9.0). If all of a session's items are done this way, offer to mark it done or skipped.
7. **Body map in the workout** [675ad628]: on the workout list, a body map of this session: planned, done so far,
   and still missing, including exercises added outside the plan. Tap for the list per muscle.
8. **Where did you feel it** [1b729e2b]: user's answer: it must help **calibrate each exercise's muscle weights** later.
   After an exercise (complete screen), optional: tap the body map where you felt it, with strong / some, plus an
   optional "limited by" chip (grip, breath, joint, balance) and free text. New optional field on the workout entry, e.g.
   `felt: { regions: { forearms: 2, lats: 1 }, limiter?: 'grip', note? }`. Calculated later: when the same exercise is felt
   differently from its weights several times (e.g. 3 of the last 4), offer to adjust its `muscleWeights` (the user confirms).
   Joint pain still goes to 🩹 Something hurts.
9. **Today, simplified** [4cfed8b7]: the user uses everything there, but it's crowded. Order: cycle card (next session +
   Start) on top; then **one combined muscle view** that merges the body map and the weekly sets list (the user's request),
   e.g. the map with the list beside or under it, sorted by what's missing, sharing one period switch; then cards and
   reminders collapsed into one "To do" card. Show the user a mock-up first.
10. **4 or 5 sessions mid-cycle** [25637a1d]: "Fit the rest of this cycle into N sessions": merges the remaining sessions'
    work into fewer sessions within the time limit, shows what would be left out, ordered by goal priority, and what to keep.
    One-off for this cycle (`cycles[].items`). Needs a goal for priorities; without one, keep the plan's order and say so.
11. **How exercises are picked** [8751afff]: in-app explainer ("How suggestions work") from the goal card: targets per muscle,
    and what the search weighs (sets below target, a muscle trained only once, too many sets in one session, neighbouring
    sessions, time, the same movement twice, few changes). Plus a nudge on the cycle card when no goal is set.

After building: record decisions in `DECISIONS.md`, release checklist, list the 11 note ids as handled.
