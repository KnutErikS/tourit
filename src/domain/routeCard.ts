/**
 * Sums for the route card (ui/routeCard.ts): how much of a route lies in each
 * slope class, its steepest pitch, and a rough time.
 *
 * Pure: no imports, so `node --test` can load it.
 */

/** Lower bounds of the slope classes above "under 30°", degrees (as NVE's steepness map). */
export const SLOPE_STEPS = [30, 35, 40, 45] as const;
/** Labels for the five classes: under 30°, 30–35°, 35–40°, 40–45°, 45°+. */
export const SLOPE_LABELS = ['under 30°', '30–35°', '35–40°', '40–45°', '45°+'] as const;

export interface SlopeSample {
  /** Metres from the start. */
  d: number;
  /** Slope around the spot, degrees (SLABS MSA40: the steep part of the ground within 40 m). */
  msa: number;
}

/** Class index 0–4 for a slope. */
export const slopeClass = (deg: number) => SLOPE_STEPS.filter((s) => deg >= s).length;

/**
 * Metres of route in each class. A sample stands for the stretch to the next
 * one; the last for the stretch to `total` (the route's length).
 */
export function slopeMetres(samples: SlopeSample[], total: number): number[] {
  const out = [0, 0, 0, 0, 0];
  samples.forEach((s, i) => {
    const to = i + 1 < samples.length ? samples[i + 1].d : Math.max(total, s.d);
    out[slopeClass(s.msa)] += Math.max(0, to - s.d);
  });
  return out;
}

/** The steepest sample and where it is; null without samples. */
export function steepestPitch(samples: SlopeSample[]): { deg: number; d: number } | null {
  let best: SlopeSample | null = null;
  for (const s of samples) if (!best || s.msa > best.msa) best = s;
  return best ? { deg: best.msa, d: best.d } : null;
}

/**
 * Rough time on skis, hours, by the common rule of 4 km and 400 m of climb an
 * hour (the Swiss "Leistungskilometer": 100 m up counts as 1 km). Descents are
 * left out: on skis they take little time compared with the climb.
 */
export const roughHours = (lengthM: number, ascentM: number) => (lengthM / 1000 + Math.max(0, ascentM) / 100) / 4;

/** "3 t 15 min", rounded to 5 minutes. */
export function fmtHours(h: number): string {
  const min = Math.max(5, Math.round((h * 60) / 5) * 5);
  const hh = Math.floor(min / 60), mm = min % 60;
  return hh ? `${hh} t${mm ? ` ${mm} min` : ''}` : `${mm} min`;
}
