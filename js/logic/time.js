const pad = (n, w = 2) => String(Math.trunc(Math.abs(n))).padStart(w, '0');

// ISO 8601 in local time with the timezone offset, e.g. 2026-12-19T18:30:00.000+01:00
export function isoLocal(d = new Date()) {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}` +
    `${sign}${pad(off / 60)}:${pad(off % 60)}`;
}

export const toMs = (iso) => (iso ? new Date(iso).getTime() : NaN);

// Local midnight at the start of the week containing `d`. weekStartsOn: 0 = Sunday, 1 = Monday.
export function weekStart(d = new Date(), weekStartsOn = 1) {
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = (s.getDay() - weekStartsOn + 7) % 7;
  s.setDate(s.getDate() - diff);
  return s;
}

// "YYYY-MM-DD" of a local date, for <input type="date">.
export function localDateKey(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Whole local days between two dates (calendar days, not 24h blocks).
export function daysBetween(a, b) {
  const da = new Date(a.getFullYear(), a.getMonth(), a.getDate());
  const db = new Date(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((db - da) / 86400000);
}

export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '–';
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${pad(min % 60)}`;
}

export function formatClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}
