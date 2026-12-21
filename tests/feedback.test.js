import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedbackMarkdown, openNotes, shortId } from '../js/logic/feedback.js';

const notes = [
  { id: 'bbbbbbbb-2', createdAt: '2026-12-21T18:40:00.000+01:00', text: 'Rest timer too long\nmaybe 60s for arms', tags: ['idea'], context: { screen: 'Workout', exercise: 'Biceps curl (cable)', phase: 'Resting', route: '#workout/now/lib-cable-curl', appVersion: '0.3.0', workoutInProgress: true } },
  { id: 'aaaaaaaa-1', createdAt: '2026-12-20T10:00:00.000+01:00', text: 'Done button hard to reach', tags: ['bug', 'design'], context: { screen: 'Today' } },
  { id: 'cccccccc-3', createdAt: '2026-12-21T19:00:00.000+01:00', text: 'old', status: 'done' },
  { id: 'dddddddd-4', createdAt: '2026-12-21T19:05:00.000+01:00', text: 'deleted', deleted: true },
];

test('openNotes hides done and deleted, oldest first', () => {
  assert.deepEqual(openNotes(notes).map((n) => n.id), ['aaaaaaaa-1', 'bbbbbbbb-2']);
});

test('markdown has a brief, a tag summary and each note with id and context, oldest first', () => {
  const md = feedbackMarkdown(openNotes(notes), { appVersion: '0.3.0', exportedAt: '2026-12-21T20:00:00.000+01:00' });
  assert.match(md, /^# Gym Tracker: developer notes/);
  assert.match(md, /For Claude/);
  assert.match(md, /2 notes/);
  assert.match(md, /\*\*By tag:\*\* bug 1 · design 1 · idea 1/);
  assert.ok(md.indexOf('Done button') < md.indexOf('Rest timer'));
  assert.match(md, /id: `aaaaaaaa`/);
  assert.match(md, /exercise: Biceps curl \(cable\) · step: Resting/);
  assert.match(md, /> Rest timer too long\n> maybe 60s for arms/);
  assert.ok(!md.includes('deleted'));
  assert.equal(shortId('12345678-abcd'), '12345678');
});
