import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockOf, runningBlock, blockMinutes, endRunningBlocks } from '../js/logic/blocks.js';
import { doneExerciseIds } from '../js/logic/stats.js';
import { isPerHand } from '../js/logic/units.js';
import { combineExercises } from '../js/logic/exercises.js';

test('blocks: find, running, minutes, end', () => {
  const w = { blocks: [
    { id: 'a', kind: 'warmup', start: '2026-12-25T17:00:00.000+01:00', end: '2026-12-25T17:08:20.000+01:00', muscles: ['chest'] },
    { id: 'b', kind: 'stretch', start: '2026-12-25T18:30:00.000+01:00' },
  ] };
  assert.equal(blockOf(w, 'warmup').id, 'a');
  assert.equal(blockOf({}, 'warmup'), null);
  assert.equal(runningBlock(w).id, 'b');
  assert.equal(blockMinutes(w.blocks[0]), 8);
  assert.equal(blockMinutes(w.blocks[1], new Date('2026-12-25T18:35:00+01:00').getTime()), 5);
  assert.ok(endRunningBlocks(w, '2026-12-25T18:40:00.000+01:00'));
  assert.equal(w.blocks[1].end, '2026-12-25T18:40:00.000+01:00');
  assert.equal(runningBlock(w), null);
  assert.equal(endRunningBlocks(w, 'x'), false);
});

test('never-done exercises and per-hand weight', () => {
  const ids = doneExerciseIds([{ sets: [{ exerciseId: 'a' }] }, { deleted: true, sets: [{ exerciseId: 'b' }] }]);
  assert.deepEqual([...ids], ['a']);
  assert.equal(isPerHand({ type: 'dumbbell' }), true);
  assert.equal(isPerHand({ type: 'cable' }), false);
  assert.equal(isPerHand({ type: 'cable', perSide: true }), true);
  assert.equal(isPerHand({ type: 'dumbbell', perSide: false }), false);
  const m = combineExercises([{ id: 'lib-x', type: 'cable' }], [{ id: 'lib-x', source: 'library', perSide: true }]);
  assert.equal(isPerHand(m.get('lib-x')), true);
});
