// Offline cache. CACHE_VERSION must match APP_VERSION in js/version.js and change on every release,
// otherwise phones keep running the old version.
const CACHE_VERSION = '1.4.1';
const CACHE = `gym-tracker-${CACHE_VERSION}`;

// Every file the app needs offline. tests/sw.test.js checks this list against the repository.
const FILES = [
  './',
  'index.html',
  'styles.css',
  'manifest.json',
  'data/exercises.json',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'js/app.js',
  'js/actions.js',
  'js/db.js',
  'js/files.js',
  'js/store.js',
  'js/timer.js',
  'js/version.js',
  'js/wakelock.js',
  'js/logic/backup.js',
  'js/logic/cardio.js',
  'js/logic/blocks.js',
  'js/logic/bodyshapes.js',
  'js/logic/constants.js',
  'js/logic/coverage.js',
  'js/logic/csv.js',
  'js/logic/early.js',
  'js/logic/effort.js',
  'js/logic/exercises.js',
  'js/logic/feedback.js',
  'js/logic/felt.js',
  'js/logic/figures.js',
  'js/logic/goals.js',
  'js/logic/ids.js',
  'js/logic/insights.js',
  'js/logic/knowledge.js',
  'js/logic/merge.js',
  'js/logic/merges.js',
  'js/logic/migrate.js',
  'js/logic/muscles.js', 'js/logic/browse.js', 'js/logic/muscleview.js',
  'js/logic/optimizer.js',
  'js/logic/plans.js',
  'js/logic/progress.js',
  'js/logic/refit.js',
  'js/logic/stats.js',
  'js/logic/styles.js',
  'js/logic/supersets.js',
  'js/logic/time.js',
  'js/logic/timing.js',
  'js/logic/units.js',
  'js/logic/vsplan.js',
  'js/logic/wellbeing.js',
  'js/ui/backbar.js',
  'js/ui/body.js',
  'js/ui/bodymap.js',
  'js/ui/charts.js',
  'js/ui/common.js',
  'js/ui/cycle.js',
  'js/ui/drag.js',
  'js/ui/early.js',
  'js/ui/exercise-form.js',
  'js/ui/exercise-picker.js',
  'js/ui/feedback.js',
  'js/ui/felt.js',
  'js/ui/figure.js',
  'js/ui/weighin.js',
  'js/ui/help.js',
  'js/ui/history.js',
  'js/ui/insights.js',
  'js/ui/merge.js',
  'js/ui/refit.js',
  'js/ui/settings.js',
  'js/ui/muscle-picker.js',
  'js/ui/plans.js',
  'js/ui/session-style.js',
  'js/ui/suggest.js',
  'js/ui/superset.js',
  'js/ui/tag-review.js',
  'js/ui/today.js',
  'js/ui/wellbeing.js',
  'js/ui/workout.js',
  'vendor/react-native-body-highlighter/body.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))),
  );
  // No skipWaiting here: the app shows "New version available" and the user decides when to reload.
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('gym-tracker-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const index = await cache.match('index.html');
      if (index) return index;
    }
    return fetch(req);
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (all.length) return all[0].focus();
    return self.clients.openWindow('./#workout');
  })());
});
