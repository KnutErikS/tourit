import type { GaugeUnit, Levels, RiverSection } from './rivers';

/**
 * How a river section's gauge reading compares with the guide's levels, and the
 * latest readings from NVE's hydrology map service (api/gauges.ts).
 */

export type LevelStatus = 'under' | 'low' | 'good' | 'high' | 'over';

export const STATUS_NAME: Record<LevelStatus, string> = {
  under: 'For lite',
  low: 'Lavt',
  good: 'Bra',
  high: 'Høyt',
  over: 'For mye',
};

/** Best first: what the list sorts by. Unknown (null) comes last. */
export const STATUS_RANK: Record<LevelStatus, number> = { good: 0, low: 1, high: 2, over: 3, under: 4 };

/**
 * Below `min` too little, below `low` low, above `max` too much, above `high`
 * high, otherwise good. Missing bounds are skipped, so a section with only a
 * minimum is good at or above it. Null without a value or without any bound.
 */
export function levelStatus(v: number | null | undefined, l: Levels | undefined): LevelStatus | null {
  if (v == null || !Number.isFinite(v) || !l) return null;
  const { min, low, high, max } = l;
  if (min == null && low == null && high == null && max == null) return null;
  if (min != null && v < min) return 'under';
  if (low != null && v < low) return 'low';
  if (max != null && v > max) return 'over';
  if (high != null && v > high) return 'high';
  return 'good';
}

/* ---------- NVE readings ---------- */

/** NVE parameter keys: 1000 stage (vannstand, m), 1001 discharge (vannføring, m³/s). */
export const PARAM = { h: 1000, q: 1001 } as const;

/** One row of NVE's HydrologiPortal map layer: one station × parameter × series version. */
export interface NveGaugeRaw {
  regine_area: number;
  main_no: number;
  point_no: number;
  param_key: number;
  version_no?: number | null;
  /** ms since 1970 (UTC). */
  dt_last_data_time: number | null;
  last_data_value: number | null;
  /** Change since the reading before. */
  last_data_change: number | null;
}

export interface Reading {
  value: number;
  change: number | null;
  time: number;
}

export type GaugeNow = Partial<Record<GaugeUnit, Reading>>;

/** '2.32.0' → '000200032000', the layer's compound_key_12 (4 + 5 + 3 digits). */
export function stationKey(id: string): string {
  const [a, b, c] = id.split('.').map((x) => parseInt(x, 10));
  if (![a, b, c].every(Number.isFinite)) throw new Error(`Ugyldig stasjonsnummer: ${id}`);
  return String(a).padStart(4, '0') + String(b).padStart(5, '0') + String(c).padStart(3, '0');
}

/** The newest reading per station and parameter (a station can have several series versions). */
export function parseGauges(rows: NveGaugeRaw[]): Map<string, GaugeNow> {
  const out = new Map<string, GaugeNow>();
  for (const r of rows) {
    const unit: GaugeUnit | null = r.param_key === PARAM.q ? 'q' : r.param_key === PARAM.h ? 'h' : null;
    if (!unit || r.last_data_value == null || !Number.isFinite(r.last_data_value) || !r.dt_last_data_time) continue;
    const id = `${r.regine_area}.${r.main_no}.${r.point_no}`;
    const now = out.get(id) ?? {};
    const known = now[unit];
    if (known && known.time >= r.dt_last_data_time) continue;
    now[unit] = { value: r.last_data_value, change: r.last_data_change ?? null, time: r.dt_last_data_time };
    out.set(id, now);
  }
  return out;
}

const HOUR = 3_600_000;
/** Older than this the reading is shown as old. */
export const OLD_READING_MS = 6 * HOUR;
/** Older than this it is not used at all (the gauge is down). */
export const DEAD_READING_MS = 3 * 24 * HOUR;

export type Trend = 'up' | 'down' | null;

/** Rising or falling since the reading before, ignoring noise. */
export function trend(r: Reading | undefined, unit: GaugeUnit): Trend {
  if (!r || r.change == null) return null;
  const noise = unit === 'q' ? Math.max(0.05, Math.abs(r.value) * 0.02) : 0.005;
  return r.change > noise ? 'up' : r.change < -noise ? 'down' : null;
}

export interface SectionNow {
  /** The reading the levels are on (discharge or stage), if the gauge has a recent one. */
  reading: Reading | null;
  status: LevelStatus | null;
  old: boolean;
  trend: Trend;
}

export function sectionNow(s: RiverSection, gauges: Map<string, GaugeNow>, now = Date.now()): SectionNow {
  const g = s.gauge;
  const r = g ? gauges.get(g.id)?.[g.unit] : undefined;
  if (!g || !r || now - r.time > DEAD_READING_MS) return { reading: null, status: null, old: false, trend: null };
  return { reading: r, status: levelStatus(r.value, g.levels), old: now - r.time > OLD_READING_MS, trend: trend(r, g.unit) };
}
