import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS, GAUGES, RIVERS, type Levels } from '../src/domain/rivers.ts';

const distKm = (a: [string, number, number], b: [string, number, number]) => {
  const r = Math.PI / 180;
  const x = (b[2] - a[2]) * r * Math.cos(((a[1] + b[1]) / 2) * r), y = (b[1] - a[1]) * r;
  return Math.hypot(x, y) * 6371;
};

test('river sections have unique ids and known areas', () => {
  const ids = RIVERS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const s of RIVERS) {
    assert.match(s.id, /^[a-z0-9-]+$/, s.id);
    assert.ok(AREAS.includes(s.area), `${s.id}: ${s.area}`);
    assert.ok(s.grade, s.id);
  }
});

test('every gauge a section uses is listed, and every listed gauge is used', () => {
  const used = new Set(RIVERS.flatMap((s) => (s.gauge ? [s.gauge.id] : [])));
  for (const id of used) assert.ok(GAUGES[id], id);
  for (const id of Object.keys(GAUGES)) assert.ok(used.has(id), `unused gauge ${id}`);
});

test('levels are in order', () => {
  const ordered = (l: Levels, what: string) => {
    const v = [l.min, l.low, l.high, l.max].filter((x) => x != null) as number[];
    for (let i = 1; i < v.length; i++) assert.ok(v[i] >= v[i - 1], `${what}: ${v.join(' ')}`);
  };
  for (const s of RIVERS) {
    if (s.gauge?.levels) ordered(s.gauge.levels, s.id);
    if (s.own) ordered(s.own, `${s.id} own`);
  }
});

test('put-ins and take-outs are in eastern Norway and roughly as far apart as the section', () => {
  for (const s of RIVERS) {
    for (const p of [s.put, s.take]) {
      assert.ok(p[1] > 58.5 && p[1] < 62.7 && p[2] > 7.3 && p[2] < 12.6, `${s.id}: ${p.join(' ')}`);
    }
    // Straight line ≤ river length (plus slack for positions to the nearest place name).
    if (s.km) assert.ok(distKm(s.put, s.take) <= s.km + 2, `${s.id}: ${distKm(s.put, s.take).toFixed(1)} km apart, ${s.km} km long`);
  }
});
