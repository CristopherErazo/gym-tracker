// Screen Wake Lock: keeps the screen on during a workout (Chrome on Android; recent iOS too).
let lock = null;
let wanted = false;

export const wakeLockSupported = () => 'wakeLock' in navigator;

export async function setWakeLock(on) {
  wanted = on;
  if (!wakeLockSupported()) return;
  if (on && !lock && document.visibilityState === 'visible') {
    try {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
    } catch { lock = null; }
  } else if (!on && lock) {
    await lock.release().catch(() => {});
    lock = null;
  }
}

document.addEventListener('visibilitychange', () => {
  if (wanted && document.visibilityState === 'visible') setWakeLock(true);
});
