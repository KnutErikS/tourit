import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atesLabel, cleanText, NOTE_MAX, parseAtes, routeMeta } from '../src/domain/ates.ts';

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
