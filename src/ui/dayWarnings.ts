import { fetchWarnings } from '../api/nve';
import type { Warning } from '../types';

/**
 * Warnings for a day other than the one shown (the next day in the region list,
 * the day before for the favourites' change), fetched once per date and kept for
 * the visit (and on the device, api/nve.ts). Null until in; `onLoad` runs then.
 */
const days = new Map<string, Map<number, Warning> | 'loading' | 'failed'>();

export function warningsOn(date: string, onLoad: () => void): Map<number, Warning> | null {
  const got = days.get(date);
  if (got instanceof Map) return got;
  if (!got) {
    days.set(date, 'loading');
    fetchWarnings(date)
      .then(({ data }) => days.set(date, data))
      .catch(() => days.set(date, 'failed'))
      .finally(onLoad);
  }
  return null;
}
