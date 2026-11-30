import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atesLabel, cleanText, NOTE_MAX, parseAtes, routeMeta, suggestAtes } from '../src/domain/ates.ts';

test('parseAtes takes 0–4 as numbers or numeric strings', () => {
  assert.deepEqual([0, 1, 2, 3, 4, '0', '3', ' 2 '].map(parseAtes), [0, 1, 2, 3, 4, 0, 3, 2]);
  assert.deepEqual([5, -1, 2.5, '', ' ', 'x', null, undefined, NaN, true].map(parseAtes), Array(10).fill(undefined));
});

test('cleanText trims, cuts and drops empty text', () => {
  assert.equal(cleanText('  Via Nelmarvarden ', 60), 'Via Nelmarvarden');
  assert.equal(cleanText('   ', 60), undefined);
  assert.equal(cleanText(42, 60), undefined);
  assert.equal(cleanText('abcdef', 3), 'abc');
  assert.equal(cleanText('ab   cd', 4), 'ab');
});

test('routeMeta keeps valid fields and leaves the rest out', () => {
  assert.deepEqual(routeMeta({ ates: 2, variant: ' Via ryggen ', note: 'Bratt topphenget' }), { ates: 2, variant: 'Via ryggen', note: 'Bratt topphenget' });
  assert.deepEqual(routeMeta({ ates: 0 }), { ates: 0 });
  assert.deepEqual(routeMeta({ ates: 7, variant: '', note: 3 }), {});
  assert.deepEqual(routeMeta(null), {});
  assert.equal(routeMeta({ note: 'x'.repeat(NOTE_MAX + 50) }).note?.length, NOTE_MAX);
  assert.ok(!('ates' in routeMeta({ ates: undefined })));
});

test('atesLabel uses the KAST names', () => {
  assert.equal(atesLabel(0), 'ATES 0 Ikke skredterreng');
  assert.equal(atesLabel(2), 'ATES 2 Utfordrende');
});

const none = { short: 0, medium: 0, long: 0 };

test('suggestAtes: gentle route without runout is class 1, never 0', () => {
  const s = suggestAtes([5000, 0, 0, 0, 0], none);
  assert.equal(s.ates, 1);
  assert.deepEqual(s.why, ['ikke noe 30°+ terreng', 'ikke noe utløp']);
});

test('suggestAtes: short steep bits and long runout alone stay class 1', () => {
  assert.equal(suggestAtes([5000, 25, 0, 0, 0], { short: 0, medium: 0, long: 400 }).ates, 1);
});

test('suggestAtes: 30°+ or short/medium runout gives class 2', () => {
  assert.equal(suggestAtes([5000, 50, 0, 0, 0], none).ates, 2);
  assert.equal(suggestAtes([5000, 0, 0, 0, 0], { short: 30, medium: 20, long: 0 }).ates, 2);
  assert.deepEqual(suggestAtes([5000, 150, 40, 0, 0], { short: 0, medium: 120, long: 0 }).why, ['190 m i 30°+ terreng', '120 m i kort eller middels utløp']);
});

test('suggestAtes: a lot of 35°+ or runout gives class 3', () => {
  assert.equal(suggestAtes([5000, 300, 120, 80, 0], none).ates, 3);
  assert.equal(suggestAtes([5000, 0, 0, 0, 0], { short: 300, medium: 200, long: 0 }).ates, 3);
  assert.equal(suggestAtes([5000, 300, 190, 0, 0], none).ates, 2);
});

test('suggestAtes: 45°+ over the limit gives class 4', () => {
  const s = suggestAtes([5000, 0, 0, 0, 100], none);
  assert.equal(s.ates, 4);
  assert.deepEqual(s.why, ['100 m i 45°+ terreng']);
  assert.equal(suggestAtes([5000, 0, 0, 0, 1200], none).why[0], '1,2 km i 45°+ terreng');
});
