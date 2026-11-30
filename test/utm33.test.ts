import { test } from 'node:test';
import assert from 'node:assert/strict';
import { norgeIBilderUrl, toUtm33 } from '../src/domain/utm33.ts';

test('toUtm33 matches known UTM 33 coordinates', () => {
  // On the central meridian: east is 500 000 m.
  const c = toUtm33(60, 15);
  assert.ok(Math.abs(c.x - 500000) < 0.01);
  assert.ok(Math.abs(c.y - 6651411) < 2, `north ${c.y}`); // 60°N, 15°E in EPSG:25833 (meridian arc × 0.9996)
  // Lyngen and Oslo-ish, checked against an independent implementation.
  const l = toUtm33(69.57, 20.1);
  assert.ok(Math.abs(l.x - 698480.3) < 1 && Math.abs(l.y - 7726206.5) < 1);
  const o = toUtm33(60, 10);
  assert.ok(Math.abs(o.x - 221288.8) < 1 && Math.abs(o.y - 6661953.0) < 1);
});

test('norgeIBilderUrl spans the box in zone 33', () => {
  const u = new URL(norgeIBilderUrl({ lat: 69.57, lng: 20.1 }, { lat: 69.63, lng: 20.3 }));
  assert.equal(u.hostname, 'norgeibilder.no');
  assert.equal(u.searchParams.get('wkid'), '25833');
  assert.ok(+u.searchParams.get('xmin')! <= 698481 && +u.searchParams.get('xmax')! >= 705667);
  assert.ok(+u.searchParams.get('ymin')! <= 7726207 && +u.searchParams.get('ymax')! >= 7733538);
});
