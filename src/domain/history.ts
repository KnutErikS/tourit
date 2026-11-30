/**
 * The weeks before a warning date for one region: the danger level NVE gave
 * each day, and the weather day by day at ridge height (850 hPa, the same
 * model hours as the lee-slope calculation, domain/wind.ts). The caller passes
 * the new snow per hour from wind.ts's `surfaces`, so the snow here matches
 * "nysnø siste fem døgn" elsewhere in the app.
 *
 * Pure: no imports, so `node --test` can load it.
 */

/** The fields of an hour we read (domain/wind.ts WindHour). */
export interface HistoryHour {
  /** ms; the hour ending at this time. */
  time: number;
  /** 850 hPa wind, m/s, and where it comes from, degrees. */
  speed: number;
  from: number;
  /** 850 hPa temperature, °C. */
  temp?: number;
  /** mm in the hour. */
  precip?: number;
}

/** Local date, YYYY-MM-DD (as util.ts isoDate). */
const isoDate = (d: Date): string => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** Days shown in the Skredvarsel tab's history. */
export const HISTORY_DAYS = 28;

export interface DangerDay {
  /** YYYY-MM-DD */
  date: string;
  /** 1–5, or 0 when there was no warning (not assessed, before the season, missing). */
  level: number;
}

/** The `days` dates ending with `end` (YYYY-MM-DD), oldest first. */
export function datesBack(end: string, days: number): string[] {
  const out: string[] = [];
  const d = new Date(end + 'T12:00:00');
  d.setDate(d.getDate() - (days - 1));
  for (let i = 0; i < days; i++) {
    out.push(isoDate(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}

/** The fields of NVE's short warning (RegionSummary/Simple) we read. */
export interface NveSimpleRaw {
  ValidFrom?: string;
  DangerLevel?: string | number;
}

/** One level per date from NVE's list for a region; dates without a warning get 0. */
export function dangerDays(list: NveSimpleRaw[], dates: string[]): DangerDay[] {
  const byDate = new Map<string, number>();
  for (const w of list) {
    const date = String(w.ValidFrom ?? '').slice(0, 10);
    const level = parseInt(String(w.DangerLevel ?? ''), 10);
    if (date && level >= 1 && level <= 5) byDate.set(date, level);
  }
  return dates.map((date) => ({ date, level: byDate.get(date) ?? 0 }));
}

/** Highest level and the number of days at 3 or more, over the days with a warning. */
export function dangerSummary(days: DangerDay[]): { max: number; atLeast3: number; rated: number } {
  const rated = days.filter((d) => d.level > 0);
  return {
    max: rated.reduce((m, d) => Math.max(m, d.level), 0),
    atLeast3: rated.filter((d) => d.level >= 3).length,
    rated: rated.length,
  };
}

export interface DayWeather {
  date: string;
  /** New snow at ridge height, cm (as in domain/wind.ts). */
  snowCm: number;
  /** Precipitation, mm (snow and rain). */
  precipMm: number;
  /** 850 hPa temperature, °C; null without data. */
  tMax: number | null;
  tMin: number | null;
  /** Strongest hourly 850 hPa wind, m/s. */
  windMax: number;
  /** Where the wind mostly came from, degrees (stronger hours count more); null when calm or no data. */
  windFrom: number | null;
  /** Hours of data that day (fewer than 24 for today, or a gap). */
  hours: number;
}

const RAD = Math.PI / 180;
/** Calmer than this, the direction says nothing. */
const CALM = 3;

/**
 * Hourly weather summed per local date; `snowCm` is the new snow in each hour.
 * An hour's precipitation is for the hour ending at its time, so an hour
 * ending at midnight belongs to the day before.
 */
export function dailyWeather(hours: HistoryHour[], snowCm: number[], dates: string[]): DayWeather[] {
  const acc = new Map(dates.map((date) => [date, {
    date, snowCm: 0, precipMm: 0, tMax: null as number | null, tMin: null as number | null, windMax: 0, u: 0, v: 0, hours: 0,
  }]));
  hours.forEach((h, i) => {
    const day = acc.get(isoDate(new Date(h.time - 1)));
    if (!day) return;
    day.hours++;
    day.snowCm += snowCm[i] ?? 0;
    day.precipMm += h.precip ?? 0;
    if (h.temp != null) {
      day.tMax = day.tMax == null ? h.temp : Math.max(day.tMax, h.temp);
      day.tMin = day.tMin == null ? h.temp : Math.min(day.tMin, h.temp);
    }
    day.windMax = Math.max(day.windMax, h.speed);
    // Weighted by speed², so the windy hours (which move snow) set the direction.
    const w = h.speed * h.speed;
    day.u += w * Math.sin(h.from * RAD);
    day.v += w * Math.cos(h.from * RAD);
  });
  return [...acc.values()].map(({ u, v, ...d }) => ({
    ...d,
    snowCm: Math.round(d.snowCm * 10) / 10,
    precipMm: Math.round(d.precipMm * 10) / 10,
    windFrom: d.windMax < CALM || (u === 0 && v === 0) ? null : (Math.atan2(u, v) / RAD + 360) % 360,
  }));
}
