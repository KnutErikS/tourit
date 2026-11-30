/**
 * A region's avalanche season so far: every day's danger level and avalanche
 * problems (from NVE's full warnings), summed up the way a forecaster would
 * look back on it: the highest level, how many days at 3 or more, which
 * problems came up most, and which aspects were exposed most often.
 *
 * Pure: no imports, so `node --test` can load it.
 */

/** One day of a region's season, kept small for storing on the device. */
export interface SeasonDay {
  /** YYYY-MM-DD */
  date: string;
  /** 1–5, 0 = no warning. */
  level: number;
  problems: {
    /** NVE's name, e.g. "Vedvarende svakt lag (flakskred)". */
    type: string;
    /** 8 chars of 0/1, N..NV clockwise (NVE's ValidExpositions); '' when not given. */
    exp: string;
  }[];
}

/** The fields of NVE's full warning (AvalancheWarningByRegion/Detail) we read. */
export interface NveDetailRaw {
  ValidFrom?: string;
  DangerLevel?: string | number;
  AvalancheProblems?: { AvalancheProblemTypeName?: string | null; ValidExpositions?: string | null }[] | null;
}

export function seasonDay(w: NveDetailRaw): SeasonDay | null {
  const date = String(w.ValidFrom ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const level = parseInt(String(w.DangerLevel ?? ''), 10);
  return {
    date,
    level: level >= 1 && level <= 5 ? level : 0,
    problems: (w.AvalancheProblems ?? []).flatMap((p) => {
      const type = (p.AvalancheProblemTypeName ?? '').trim();
      if (!type) return [];
      const exp = /^[01]{8}$/.test(p.ValidExpositions ?? '') ? p.ValidExpositions! : '';
      return [{ type, exp }];
    }),
  };
}

const pad = (n: number) => String(n).padStart(2, '0');
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m: 1–12

export interface SeasonRange {
  /** First and last date shown, YYYY-MM-DD. */
  from: string;
  to: string;
  /** "2025–26" */
  label: string;
  /** The date is outside the season (June–November): this is the last one. */
  previous: boolean;
}

/**
 * The season a date belongs to. NVE warns daily from 1 December to 31 May.
 * Within a season: from 1 December up to the date. Between seasons: the whole
 * season before.
 */
export function seasonRange(date: string): SeasonRange {
  const y = +date.slice(0, 4), m = +date.slice(5, 7);
  const startYear = m === 12 ? y : y - 1;
  const label = `${startYear}–${String(startYear + 1).slice(2)}`;
  const from = `${startYear}-12-01`;
  if (m === 12 || m <= 5) return { from, to: date, label, previous: false };
  return { from, to: `${startYear + 1}-05-31`, label, previous: true };
}

export interface SeasonMonth {
  /** "2026-01" */
  month: string;
  from: string;
  to: string;
  /** The whole month is in the range (so a stored copy never needs fetching again once it's in the past). */
  whole: boolean;
}

/** The range split into calendar months (NVE answers a month in 2–4 s; the whole season at once takes over 30). */
export function seasonMonths(r: { from: string; to: string }): SeasonMonth[] {
  const out: SeasonMonth[] = [];
  let y = +r.from.slice(0, 4), m = +r.from.slice(5, 7);
  for (;;) {
    const month = `${y}-${pad(m)}`;
    if (month > r.to.slice(0, 7)) break;
    const first = `${month}-01`, last = `${month}-${pad(lastDay(y, m))}`;
    const from = first < r.from ? r.from : first, to = last > r.to ? r.to : last;
    out.push({ month, from, to, whole: from === first && to === last });
    if (++m > 12) (m = 1), y++;
  }
  return out;
}

export interface SeasonStats {
  /** Days with a warning. */
  rated: number;
  max: number;
  /** Days at the highest level. */
  maxDays: number;
  atLeast3: number;
  /** Days per level, index 1–5 (0 unused). */
  byLevel: number[];
  /** Problems by the number of days they were in the warning, most first. */
  problems: { type: string; days: number }[];
  /** Days each aspect (N..NV) was exposed in at least one problem. */
  aspects: number[];
  /** Days with at least one problem with aspects given. */
  aspectDays: number;
}

export function seasonStats(days: SeasonDay[]): SeasonStats {
  const byLevel = [0, 0, 0, 0, 0, 0];
  const problems = new Map<string, number>();
  const aspects = [0, 0, 0, 0, 0, 0, 0, 0];
  let aspectDays = 0;
  for (const d of days) {
    if (!d.level) continue;
    byLevel[d.level]++;
    for (const type of new Set(d.problems.map((p) => p.type))) problems.set(type, (problems.get(type) ?? 0) + 1);
    const withExp = d.problems.filter((p) => p.exp);
    if (!withExp.length) continue;
    aspectDays++;
    for (let k = 0; k < 8; k++) if (withExp.some((p) => p.exp[k] === '1')) aspects[k]++;
  }
  const max = byLevel.reduce((m, n, l) => (n ? l : m), 0);
  return {
    rated: byLevel.reduce((a, b) => a + b, 0),
    max,
    maxDays: max ? byLevel[max] : 0,
    atLeast3: byLevel[3] + byLevel[4] + byLevel[5],
    byLevel,
    problems: [...problems].map(([type, n]) => ({ type, days: n })).sort((a, b) => b.days - a.days || a.type.localeCompare(b.type)),
    aspects,
    aspectDays,
  };
}
