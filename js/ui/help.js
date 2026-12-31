// "How it works" guide. Opens on first launch and from the ? buttons.
import { openSheet, closeSheet, $ } from './common.js';
import { PRIORITIES } from '../logic/goals.js';

const SEEN = 'gt.helpSeen';

const range = (p) => `${PRIORITIES[p].min}–${PRIORITIES[p].max}`;

const SECTIONS = {
  start: {
    title: 'Getting started',
    html: `<ol class="steps">
      <li><span><b>Tap “Start workout”</b>when you arrive at the gym (on Today).</span></li>
      <li class="c-warn"><span><b>Warm-up (optional)</b>“🏃 Start with cardio” logs the treadmill or bike. Then tap “🔥 Start warm-up”, and “Finish” when done. Add muscles or a note if you like. “🧘 Stretching” works the same at the end.</span></li>
      <li><span><b>Add an exercise</b>Search by name or tap a muscle. Missing one? “New exercise” takes 15 seconds.</span></li>
      <li><span><b>Setup</b>Write the 📌 machine setup (seat, pads…), choose weight, reps and number of sets (4 by default), tap “Start sets”.</span></li>
      <li class="c-go"><span><b>Do a set, tap the big green “Done”</b>The same weight and reps are used for the next set.</span></li>
      <li class="c-rest"><span><b>Rest</b>The screen shows a big timer. The phone vibrates when it's time for the next set.</span></li>
      <li><span><b>Exercise complete</b>After the last set there's no rest timer: tap “Next exercise”. Need an extra set? Tap “One more set”.</span></li>
      <li class="c-go"><span><b>Finish</b>Back in the list, tap “Finish workout”. Today then shows what you trained this week.</span></li>
    </ol>`,
  },
  cycle: {
    title: 'Cycles and sessions (optional)',
    html: `<ol class="steps">
      <li><span><b>Build a cycle</b>On Today tap “Build a cycle”. Add sessions (empty, or copied from a past workout), then exercises with sets and reps.</span></li>
      <li class="c-go"><span><b>Start the next session</b>Its exercises are already in the list. You can still add, skip or change anything while training.</span></li>
      <li><span><b>Any order, any day</b>Tap another session on Today to do it first, or skip it this time. When all are done, the next start begins a new cycle.</span></li>
      <li class="c-rest"><span><b>What's missing</b>Muscle map → “This cycle” → “Still missing” shows what the plan has left.</span></li>
      <li><span><b>Suggestions</b>Cycle → “Choose a goal” gives every muscle a target and suggests a few changes, with reasons. If you skip or swap something, Today offers to adjust the sessions left.</span></li>
      <li><span><b>Shorter or longer today</b>Say how much time you have. A short session uses supersets and moves what doesn't fit to later sessions; a long one adds what the cycle is short of.</span></li>
      <li><span><b>Fewer or more sessions</b>Can't do all sessions this time? “Fewer or more sessions this cycle” puts the most useful work in the ones you can do and shows what is left out. You can change it again at any time.</span></li>
      <li><span><b>Done early</b>Did an exercise of a later session today? The app offers to take it off there.</span></li>
      <li><span><b>Supersets</b>⋯ on an exercise → “Superset with…”. The app switches between the two and starts the rest after both.</span></li>
    </ol>
    <p class="small muted">Times come from your own past workouts. Trained without the plan? Open the workout, tap ⋯ and choose the session it counts as.</p>`,
  },
  picked: {
    title: 'How exercises are picked',
    html: `<p><b>The app never changes your plan by itself.</b> Your sessions hold the exercises that you (or the file you imported) put there. Suggestions only come when you ask, and you tick the ones you want.</p>
    <p><b>1. Targets.</b> Your goal gives each muscle a number of sets per cycle: main goal ${range('focus')}, normal ${range('normal')}, light ${range('light')}. A set counts 1 for the main muscles of an exercise and ½ or ¼ for the ones that help. Without a goal there are no targets, so nothing is suggested.</p>
    <p><b>2. What makes a plan better.</b> The app tries small changes (a set more or less, add, remove, swap) and keeps those that help most against:</p>
    <ul class="tips"><li>muscles below their target; your main goal weighs most</li><li>a muscle trained in only one session</li><li>too many sets for one muscle in one session (more than about 10)</li><li>hard work for the same muscle in sessions that follow each other</li><li>sessions over your time limit</li><li>two exercises in a session that do almost the same</li></ul>
    <p><b>3. As little change as possible.</b> Every change has a price, so a good plan stays as it is. Exercises you have done before are preferred, and those for your main goal are the last to go. Each suggestion shows its reason.</p>
    <p><b>Fewer sessions this cycle:</b> the sets that still help your goal most get a place first, until the time is full. The rest is listed as left out.</p>
    <p class="small muted">It doesn't look at how you slept, at pain, or at which exercise is “best” for a muscle. Goal and priorities: Today → ✎ on the cycle → Goal.</p>`,
  },
  log: {
    title: 'During an exercise',
    html: `<ol class="steps">
      <li><span><b>Setup (once)</b>The table shows last time next to today, set by set, and the plan above it. 📌 Machine setup is remembered for next time. Choose weight, reps and sets.</span></li>
      <li><span><b>💡 Suggestion</b>Weight and reps are filled in from your past workouts, with the reason. “Use last time” goes back to those values. Own weight step: ✎ Edit exercise. Turn it off in Settings → Workout.</span></li>
      <li><span><b>▶ How to do it</b>Shows the movement with short tips and the path of your hands or feet. Not every exercise has one. Wrong one? Choose another in ✎ Edit exercise.</span></li>
      <li class="c-go"><span><b>Sets</b>The screen shows the next set (e.g. “Set 2 of 4”), dots for your progress and a big green Done button.</span></li>
      <li class="c-rest"><span><b>Rest</b>Big countdown. −15 / +15 / Skip if you need. Tap how many more reps you could have done (optional).</span></li>
      <li><span><b>💪 Where did you feel it?</b>After an exercise, tap the muscles you felt and what stopped you, e.g. grip. If it keeps differing from what the exercise is meant for, the app offers to adjust its muscles. Optional.</span></li>
      <li class="c-warn"><span><b>Need to change something?</b>Open “Change weight / reps” (e.g. heavier, or fewer reps). Tap a finished set to fix it. “− set” and “＋ set” change today's number of sets.</span></li>
    </ol>
    <p class="small muted">Weight: dumbbells per hand (2 × 20 kg → 20); other exercises can be set to per hand in ✎ Edit exercise. Drag ⠿ to reorder the list. Machines can show kg or lb: use the kg | lb switch. Assisted machines: enter the assistance; less assistance = stronger. 📌 Machine setup is remembered; 📝 Note for today is only for this workout.</p>`,
  },
  today: {
    title: 'The Today screen',
    html: `<p><b>Cycle:</b> the next session and its start button. Tap a letter to see that session, start it or skip it. “Other ways to train today”: shorter or longer, without the plan, fewer or more sessions.</p>
    <p><b>📋 To do:</b> everything that waits for you, e.g. a backup or a suggestion for the cycle. Tap to open it.</p>
    <p><b>Muscles:</b> the colour shows how much of its target a muscle has: the plan for “This cycle”, the weekly target for “7 days” and “This week”. The list beside it starts with what is missing most: compared with the plan for “This cycle”, with your weekly targets for “7 days” and “This week”. Tap a muscle for its exercises. “Show all muscles” has every number and when you last trained it.</p>
    <p><b>Colors</b> in the weekly list:</p>
    <div class="legend">
      <div><span class="pill met">✓ Done</span><span>Weekly target reached.</span></div>
      <div><span class="pill recent">Resting</span><span>Trained in the last 48 hours. Let it recover.</span></div>
      <div><span class="pill behind">5 to go</span><span>Trained this week but below target.</span></div>
      <div><span class="pill none">Not yet</span><span>No sets this week. Good candidate for today!</span></div>
    </div>
    <p class="small muted">In the weeks only an exercise's main muscles count, as in the weekly targets; in a cycle helping muscles count ½ or ¼. Warm-up sets don't count. Change targets in Settings.</p>`,
  },
  extras: {
    title: 'Rest timer, warm-up, reps left',
    html: `<div class="legend">
      <div><span class="pill recent">Rest</span><span>Starts by itself after each saved set. Use −15 / +15 or Skip. Change the default in Settings.</span></div>
      <div><span class="pill behind">Warm-up</span><span>Turn on for light practice sets before the real ones. They're saved but don't count and don't start the timer.</span></div>
      <div><span class="pill none">Reps left</span><span>After a set: how many more reps could you have done? 0 = none, 3+ = easy. One tap, optional. For building muscle, aim for 0–3 left. Turn the question off in Settings → Workout.</span></div>
      <div><span class="pill none">To failure</span><span>On the last set you can do as many reps as possible and enter how many you got. It shows your real strength; every few weeks is enough. Skip it on heavy squats or presses without a spotter.</span></div>
    </div>`,
  },
  progress: {
    title: 'Progress, how you feel, pain',
    html: `<p><b>History → Progress:</b> sets per week or cycle, and a chart for every exercise. Touch a chart to see its values.</p>
    <p><b>Vs plan:</b> open a past workout of a session and switch the map to see where you did less or more than planned.</p>
    <p><b>How do you feel?</b> Sleep, energy and soreness before the first set. Optional; turn it off in Settings → Workout.</p>
    <p><b>🩹 Something hurts:</b> ⋯ on an exercise. The next time you do it, the app reminds you.</p>
    <p><b>Body:</b> weight with its 7-day average, waist, and a posture check against a wall, about once a month.</p>`,
  },
  backup: {
    title: 'Keep your data safe',
    html: `<p>Everything is stored <b>only on this phone</b>. Clearing Chrome's data or losing the phone deletes it.</p>
    <p>Every week or so: Settings → <b>Export backup</b> → save to Google Drive. To restore: Settings → Import backup.</p>`,
  },
};

export function openHelp(first = 'start') {
  const order = [first, ...Object.keys(SECTIONS).filter((k) => k !== first)];
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">How it works</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    ${order.map((k, i) => `<details class="card" ${i === 0 ? 'open' : ''}><summary><b>${SECTIONS[k].title}</b></summary><div style="margin-top:.6rem">${SECTIONS[k].html}</div></details>`).join('')}
    <button class="primary big" data-x="close">Got it</button>`, { onClose: () => localStorage.setItem(SEEN, '1') });
  sheet.onclick = (e) => { if (e.target.closest('[data-x="close"]')) closeSheet(); };
}

export const helpSeen = () => localStorage.getItem(SEEN) === '1';

// Short inline explanations for the ⓘ buttons.
export const TIPS = {
  warmup: 'Warm-up: a light set before the real ones (starts at about half the weight; change it if you like). Saved, but not counted and no rest timer.',
  rir: 'Reps left: how many more you could have done with good form. 0 = none, 3+ = easy. Optional; tap again to clear.',
  failure: 'As many reps as possible with good form; you enter how many you got. Every few weeks is enough. Use a spotter or a machine.',
  unit: 'Shows this exercise in kg or lb (e.g. a machine labeled in lb). Saved for next time.',
};
