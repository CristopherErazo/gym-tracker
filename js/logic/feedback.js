// Developer-mode notes: the user's thoughts about the app, recorded while using it.
// Exported as Markdown written to be read by Claude in the next development session.

export const FEEDBACK_TAGS = ['bug', 'idea', 'confusing', 'design'];
export const TAG_LABELS = { bug: '🐞 Bug', idea: '💡 Idea', confusing: '❓ Confusing', design: '🎨 Design' };

const pad = (n) => String(n).padStart(2, '0');
const stamp = (iso) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const shortId = (id) => String(id).slice(0, 8);

export const openNotes = (notes) =>
  notes.filter((n) => !n.deleted && n.status !== 'done').sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));

function contextLine(c = {}) {
  const parts = [];
  if (c.screen) parts.push(`screen: ${c.screen}`);
  if (c.exercise) parts.push(`exercise: ${c.exercise}`);
  if (c.phase) parts.push(`step: ${c.phase}`);
  if (c.route) parts.push(`route: \`${c.route}\``);
  if (c.workoutInProgress) parts.push('during a workout');
  if (c.appVersion) parts.push(`app ${c.appVersion}`);
  if (c.textSize) parts.push(`text size ${c.textSize}`);
  if (c.viewport) parts.push(`viewport ${c.viewport}`);
  return parts.join(' · ');
}

// Markdown for Claude: a short brief, a tag summary, then every note oldest first with its context.
export function feedbackMarkdown(notes, { appVersion = '', exportedAt = new Date().toISOString() } = {}) {
  const list = notes.filter((n) => !n.deleted).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  const counts = {};
  for (const n of list) for (const t of n.tags?.length ? n.tags : ['untagged']) counts[t] = (counts[t] || 0) + 1;
  const range = list.length ? `${stamp(list[0].createdAt).slice(0, 10)} → ${stamp(list[list.length - 1].createdAt).slice(0, 10)}` : '—';
  const out = [
    '# Gym Tracker: developer notes',
    '',
    `Exported ${stamp(exportedAt)} · app ${appVersion} · ${list.length} note${list.length === 1 ? '' : 's'} · ${range}`,
    '',
    '> **For Claude:** these are the user\'s own notes, written on their phone while using the app (often mid-workout, so short or dictated).',
    '> Each note has an id and the screen it was written on. Read `CLAUDE.md` and `docs/FEEDBACK.md` in the repository, then:',
    '> group related notes, say what each one means for the app, propose a prioritised plan (quick fixes first), and ask about anything unclear before building.',
    '> When a note is handled, list its id so the user can mark it done in the app.',
    '',
    `**By tag:** ${Object.entries(counts).map(([t, c]) => `${t} ${c}`).join(' · ') || 'none'}`,
    '',
    '---',
    '',
  ];
  list.forEach((n, i) => {
    const tags = (n.tags || []).map((t) => TAG_LABELS[t] || t).join(', ');
    out.push(`## ${i + 1}. ${stamp(n.createdAt)}${tags ? ` · ${tags}` : ''}${n.status === 'done' ? ' · ✅ done' : ''}`);
    out.push(`id: \`${shortId(n.id)}\` · ${contextLine(n.context)}`);
    out.push('');
    for (const line of String(n.text || '').trim().split('\n')) out.push(`> ${line}`);
    out.push('');
  });
  return out.join('\n');
}
