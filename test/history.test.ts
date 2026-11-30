import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyWeather, dangerDays, dangerSummary, datesBack, type HistoryHour } from '../src/domain/history.ts';

test('datesBack gives the days ending with the date, oldest first, across a month', () => {
  assert.deepEqual(datesBack('2026-03-02', 4), ['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02']);
  assert.equal(datesBack('2026-03-14', 28).length, 28);
});

test('dangerDays fills days without a warning with 0', () => {
  const dates = datesBack('2026-03-03', 3);
  const days = dangerDays([
    { ValidFrom: '2026-03-01T00:00:00', DangerLevel: '3' },
    { ValidFrom: '2026-03-02T00:00:00', DangerLevel: '0' },
    { ValidFrom: '2026-02-20T00:00:00', DangerLevel: '4' }, // outside the dates
  ], dates);
  assert.deepEqual(days, [{ date: '2026-03-01', level: 3 }, { date: '2026-03-02', level: 0 }, { date: '2026-03-03', level: 0 }]);
  assert.deepEqual(dangerSummary(days), { max: 3, atLeast3: 1, rated: 1 });
});

const at = (iso: string) => new Date(iso).getTime();
const hour = (iso: string, h: Partial<HistoryHour>): HistoryHour => ({ time: at(iso), speed: 0, from: 0, temp: -8, precip: 0, ...h });

test('dailyWeather sums per local day; the hour ending at midnight is the day before', () => {
  const hours = [
    hour('2026-03-01T12:00:00', { precip: 2, speed: 12, from: 250, temp: -6 }),
    hour('2026-03-02T00:00:00', { precip: 1, speed: 4, from: 240, temp: -9 }), // ends 1 March
    hour('2026-03-02T12:00:00', { precip: 0, speed: 1, from: 90, temp: -3 }),
  ];
  const [d1, d2] = dailyWeather(hours, [2.4, 1.2, 0], ['2026-03-01', '2026-03-02']);
  assert.equal(d1.hours, 2);
  assert.equal(d1.precipMm, 3);
  assert.equal(d1.snowCm, 3.6);
  assert.equal(d1.tMax, -6);
  assert.equal(d1.tMin, -9);
  assert.equal(d1.windMax, 12);
  assert.ok(d1.windFrom! > 240 && d1.windFrom! < 255, 'the windy hour sets the direction');
  assert.equal(d2.windFrom, null, 'calm: no direction');
  assert.equal(d2.snowCm, 0);
});

test('dailyWeather: days without hours are empty, not missing', () => {
  const [d] = dailyWeather([], [], ['2026-03-01']);
  assert.deepEqual(d, { date: '2026-03-01', snowCm: 0, precipMm: 0, tMax: null, tMin: null, windMax: 0, windFrom: null, hours: 0 });
});
