import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeRecords, previewImport } from '../js/logic/merge.js';
import { buildExport, parseImport } from '../js/logic/backup.js';
import { checkVersion, migrate } from '../js/logic/migrate.js';

const r = (id, updatedAt, extra = {}) => ({ id, updatedAt, ...extra });

test('merge keeps the newer updatedAt and adds new records', () => {
  const local = [r('a', '2026-12-01T10:00:00.000+01:00', { v: 1 }), r('b', '2026-12-05T10:00:00.000+01:00', { v: 1 })];
  const incoming = [r('a', '2026-12-02T10:00:00.000+01:00', { v: 2 }), r('b', '2026-12-04T10:00:00.000+01:00', { v: 0 }), r('c', '2026-12-01T10:00:00.000+01:00')];
  const m = mergeRecords(local, incoming);
  const byId = Object.fromEntries(m.merged.map((x) => [x.id, x]));
  assert.equal(byId.a.v, 2);
  assert.equal(byId.b.v, 1);
  assert.ok(byId.c);
  assert.equal(m.added.length, 1);
  assert.equal(m.updated.length, 1);
  assert.equal(m.unchanged, 1);
});

test('compares instants, not strings, across offsets', () => {
  const local = [r('a', '2026-12-01T10:00:00.000+01:00', { v: 1 })];
  const incoming = [r('a', '2026-12-01T09:30:00.000+00:00', { v: 2 })]; // 10:30 Rome → newer
  assert.equal(mergeRecords(local, incoming).merged[0].v, 2);
});

test('importing the same data twice creates no duplicates and no changes', () => {
  const data = { settings: [r('settings', '2026-12-01T10:00:00.000+01:00')], exercises: [], workouts: [r('w1', '2026-12-01T10:00:00.000+01:00', { sets: [] })], body: [] };
  const p = previewImport(data, data);
  for (const s of Object.values(p)) { assert.equal(s.added, 0); assert.equal(s.updated, 0); }
});

test('tombstones win when newer', () => {
  const local = [r('w', '2026-12-01T10:00:00.000+01:00')];
  const incoming = [r('w', '2026-12-02T10:00:00.000+01:00', { deleted: true })];
  assert.equal(mergeRecords(local, incoming).merged[0].deleted, true);
});

test('export → parse round trip', () => {
  const data = { settings: [r('settings', 'x')], exercises: [], workouts: [r('w', 'y', { sets: [{ id: 's', kg: -20 }] })], body: [] };
  const file = JSON.stringify(buildExport(data, { exportedAt: 'now', appVersion: '0.1.0' }));
  const back = parseImport(file);
  assert.equal(back.ok, true);
  assert.deepEqual(back.data.workouts, data.workouts);
});

test('parseImport refuses other files and newer schemas', () => {
  assert.equal(parseImport('nope').ok, false);
  assert.equal(parseImport('{"app":"other"}').ok, false);
  const newer = parseImport(JSON.stringify({ app: 'gym-tracker', schemaVersion: 99 }));
  assert.equal(newer.ok, false);
  assert.match(newer.error, /newer/);
});

test('migrations run in order and only add data', () => {
  assert.equal(checkVersion(1, 1), 'ok');
  assert.equal(checkVersion(1, 3), 'upgrade');
  assert.equal(checkVersion(4, 3), 'too-new');
  assert.equal(checkVersion(undefined), 'invalid');
  const steps = {
    1: (d) => ({ ...d, body: d.body.map((b) => ({ ...b, a: 1 })) }),
    2: (d) => ({ ...d, body: d.body.map((b) => ({ ...b, b: b.a + 1 })) }),
  };
  const out = migrate({ body: [{ id: 'x' }] }, 1, 3, steps);
  assert.deepEqual(out.body[0], { id: 'x', a: 1, b: 2 });
  assert.throws(() => migrate({}, 1, 3, { 1: (d) => d }));
  const parsed = parseImport(JSON.stringify({ app: 'gym-tracker', schemaVersion: 1, body: [{ id: 'x' }] }), { current: 3, steps });
  assert.equal(parsed.data.body[0].b, 2);
});
