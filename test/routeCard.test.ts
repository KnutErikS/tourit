import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmtHours, roughHours, slopeClass, slopeMetres, steepestPitch } from '../src/domain/routeCard.ts';

test('slopeClass follows the steepness map classes', () => {
  assert.deepEqual([12, 29.9, 30, 34.9, 35, 40, 44, 45, 60].map(slopeClass), [0, 0, 1, 1, 2, 3, 3, 4, 4]);
});

test('slopeMetres: each sample stands for the stretch to the next, the last to the end', () => {
  const s = [{ d: 0, msa: 20 }, { d: 100, msa: 32 }, { d: 150, msa: 41 }, { d: 175, msa: 25 }];
  assert.deepEqual(slopeMetres(s, 200), [125, 50, 0, 25, 0]);
  assert.deepEqual(slopeMetres([], 200), [0, 0, 0, 0, 0]);
});

test('steepestPitch finds the steepest sample', () => {
  assert.deepEqual(steepestPitch([{ d: 0, msa: 20 }, { d: 50, msa: 38 }, { d: 75, msa: 31 }]), { deg: 38, d: 50 });
  assert.equal(steepestPitch([]), null);
});

test('roughHours: 4 km and 400 m of climb an hour', () => {
  assert.equal(roughHours(4000, 0), 1);
  assert.equal(roughHours(4000, 800), 3);
  assert.equal(fmtHours(3), '3 t');
  assert.equal(fmtHours(1.26), '1 t 15 min');
  assert.equal(fmtHours(0.3), '20 min');
  assert.equal(fmtHours(0.01), '5 min');
});
