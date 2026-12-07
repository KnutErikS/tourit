import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEAD_READING_MS, levelStatus, OLD_READING_MS, parseGauges, PARAM, sectionNow, stationKey, trend, type NveGaugeRaw } from '../src/domain/riverLevel.ts';
import type { RiverSection } from '../src/domain/rivers.ts';

test('levelStatus places a value in the guide’s zones', () => {
  const l = { min: 10, low: 15, high: 25, max: 40 };
  assert.equal(levelStatus(5, l), 'under');
  assert.equal(levelStatus(12, l), 'low');
  assert.equal(levelStatus(15, l), 'good');
  assert.equal(levelStatus(25, l), 'good');
  assert.equal(levelStatus(30, l), 'high');
  assert.equal(levelStatus(41, l), 'over');
});

test('levelStatus skips missing bounds and needs a value and a bound', () => {
  assert.equal(levelStatus(8, { min: 5 }), 'good');
  assert.equal(levelStatus(4, { min: 5 }), 'under');
  assert.equal(levelStatus(100, { low: 15, high: 20 }), 'high');
  assert.equal(levelStatus(10, { low: 15, high: 20 }), 'low');
  assert.equal(levelStatus(null, { min: 5 }), null);
  assert.equal(levelStatus(NaN, { min: 5 }), null);
  assert.equal(levelStatus(5, {}), null);
  assert.equal(levelStatus(5, undefined), null);
});

test('stationKey pads NVE station numbers to the layer’s 12-digit key', () => {
  assert.equal(stationKey('2.32.0'), '000200032000');
  assert.equal(stationKey('311.460.0'), '031100460000');
  assert.equal(stationKey('2.1151.0'), '000201151000');
  assert.throws(() => stationKey('2.x'));
});

const row = (o: Partial<NveGaugeRaw>): NveGaugeRaw => ({
  regine_area: 2, main_no: 32, point_no: 0, param_key: PARAM.q, version_no: 1,
  dt_last_data_time: 1_000, last_data_value: 10, last_data_change: 0, ...o,
});

test('parseGauges keeps the newest reading per station and parameter', () => {
  const g = parseGauges([
    row({ last_data_value: 10, dt_last_data_time: 1_000 }),
    row({ last_data_value: 12, dt_last_data_time: 2_000, version_no: 2 }),
    row({ last_data_value: 11, dt_last_data_time: 1_500 }),
    row({ param_key: PARAM.h, last_data_value: 1.23, dt_last_data_time: 2_000 }),
    row({ main_no: 595, last_data_value: null }),
    row({ main_no: 614, param_key: 17 }),
  ]);
  assert.deepEqual([...g.keys()], ['2.32.0']);
  assert.equal(g.get('2.32.0')!.q!.value, 12);
  assert.equal(g.get('2.32.0')!.h!.value, 1.23);
});

test('trend ignores noise', () => {
  assert.equal(trend({ value: 20, change: 0.2, time: 0 }, 'q'), null);
  assert.equal(trend({ value: 20, change: 1, time: 0 }, 'q'), 'up');
  assert.equal(trend({ value: 2, change: -0.01, time: 0 }, 'h'), 'down');
  assert.equal(trend({ value: 2, change: null, time: 0 }, 'h'), null);
});

test('sectionNow marks old readings and drops dead ones', () => {
  const s: RiverSection = {
    id: 't', river: 'T', area: 'Telemark', grade: 'III', put: ['a', 59, 9], take: ['b', 59, 9.1],
    gauge: { id: '2.32.0', unit: 'q', levels: { low: 10, high: 20 } },
  };
  const now = 10 * DEAD_READING_MS;
  const at = (age: number) => parseGauges([row({ dt_last_data_time: now - age, last_data_value: 15 })]);
  assert.deepEqual({ ...sectionNow(s, at(60_000), now), reading: null }, { reading: null, status: 'good', old: false, trend: null });
  assert.equal(sectionNow(s, at(OLD_READING_MS + 1), now).old, true);
  assert.equal(sectionNow(s, at(DEAD_READING_MS + 1), now).status, null);
  assert.equal(sectionNow({ ...s, gauge: undefined }, at(0), now).reading, null);
});
