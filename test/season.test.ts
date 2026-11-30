import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seasonDay, seasonMonths, seasonRange, seasonStats, type SeasonDay } from '../src/domain/season.ts';

test('seasonRange: within the season up to the date, between seasons the last one', () => {
  assert.deepEqual(seasonRange('2026-03-14'), { from: '2025-12-01', to: '2026-03-14', label: '2025–26', previous: false });
  assert.deepEqual(seasonRange('2026-12-05'), { from: '2026-12-01', to: '2026-12-05', label: '2026–27', previous: false });
  assert.deepEqual(seasonRange('2026-11-30'), { from: '2025-12-01', to: '2026-05-31', label: '2025–26', previous: true });
});

test('seasonMonths splits into months; only full months are whole', () => {
  const ms = seasonMonths({ from: '2025-12-01', to: '2026-02-10' });
  assert.deepEqual(ms.map((m) => [m.month, m.from, m.to, m.whole]), [
    ['2025-12', '2025-12-01', '2025-12-31', true],
    ['2026-01', '2026-01-01', '2026-01-31', true],
    ['2026-02', '2026-02-01', '2026-02-10', false],
  ]);
  assert.equal(seasonMonths({ from: '2025-12-01', to: '2026-05-31' }).at(-1)!.to, '2026-05-31');
});

test('seasonDay keeps level, problem names and valid expositions', () => {
  const d = seasonDay({
    ValidFrom: '2026-03-14T00:00:00', DangerLevel: '3',
    AvalancheProblems: [
      { AvalancheProblemTypeName: 'Fokksnø (flakskred)', ValidExpositions: '11000001' },
      { AvalancheProblemTypeName: 'Vedvarende svakt lag (flakskred)', ValidExpositions: null },
      { AvalancheProblemTypeName: '' },
    ],
  });
  assert.deepEqual(d, { date: '2026-03-14', level: 3, problems: [{ type: 'Fokksnø (flakskred)', exp: '11000001' }, { type: 'Vedvarende svakt lag (flakskred)', exp: '' }] });
  assert.equal(seasonDay({ ValidFrom: 'x' }), null);
  assert.equal(seasonDay({ ValidFrom: '2026-03-14T00:00:00', DangerLevel: '0' })!.level, 0);
});

test('seasonStats counts levels, problems per day and aspects per day', () => {
  const day = (date: string, level: number, problems: SeasonDay['problems'] = []): SeasonDay => ({ date, level, problems });
  const s = seasonStats([
    day('2026-01-01', 3, [{ type: 'Fokksnø', exp: '11000000' }, { type: 'Fokksnø', exp: '01100000' }]), // same problem twice: one day
    day('2026-01-02', 4, [{ type: 'Vedvarende', exp: '10000000' }, { type: 'Fokksnø', exp: '' }]),
    day('2026-01-03', 2, [{ type: 'Fokksnø', exp: '' }]),
    day('2026-01-04', 0, [{ type: 'Fokksnø', exp: '11111111' }]), // no warning: not counted
  ]);
  assert.equal(s.rated, 3);
  assert.equal(s.max, 4);
  assert.equal(s.maxDays, 1);
  assert.equal(s.atLeast3, 2);
  assert.deepEqual(s.byLevel, [0, 0, 1, 1, 1, 0]);
  assert.deepEqual(s.problems, [{ type: 'Fokksnø', days: 3 }, { type: 'Vedvarende', days: 1 }]);
  assert.deepEqual(s.aspects, [2, 1, 1, 0, 0, 0, 0, 0]);
  assert.equal(s.aspectDays, 2);
});
