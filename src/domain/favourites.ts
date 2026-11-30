/**
 * Favourites, kept on the device (ui/favourites.ts): forecast regions and own
 * places (a peak, a car park). Plus the small sums the favourites list shows:
 * a place's weather over a day, and what is new since the last visit.
 *
 * Pure: no imports, so `node --test` can load it.
 */

export interface FavPlace {
  /** Made when saved; stays when renamed. */
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** Height of the point when saved, m (the weather is adjusted to it). */
  elev?: number;
}

export interface Favourites {
  regions: number[];
  places: FavPlace[];
}

export const NO_FAVOURITES: Favourites = { regions: [], places: [] };

/** At most this many places (each one is a weather request when the list is shown). */
export const MAX_PLACES = 20;

/** Favourites read from storage, keeping only what is valid. */
export function readFavourites(json: unknown): Favourites {
  if (!json || typeof json !== 'object') return NO_FAVOURITES;
  const f = json as Partial<Favourites>;
  const regions = Array.isArray(f.regions) ? [...new Set(f.regions.filter((r) => Number.isInteger(r)))] : [];
  const places = Array.isArray(f.places)
    ? f.places.filter((p): p is FavPlace => !!p && typeof p.id === 'string' && typeof p.name === 'string' && Number.isFinite(p.lat) && Number.isFinite(p.lng))
        .map((p) => ({ id: p.id, name: p.name.slice(0, 60), lat: p.lat, lng: p.lng, ...(Number.isFinite(p.elev) ? { elev: p.elev } : {}) }))
        .slice(0, MAX_PLACES)
    : [];
  return { regions, places };
}

export const toggleRegion = (f: Favourites, id: number): Favourites => ({
  ...f,
  regions: f.regions.includes(id) ? f.regions.filter((r) => r !== id) : [...f.regions, id],
});

/** A place within this many metres of a saved one is the same place. */
const SAME_M = 30;
const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return R * Math.hypot(dLat, dLng);
};

/** The saved place at this spot, if any. */
export const placeAt = (f: Favourites, p: { lat: number; lng: number }) => f.places.find((q) => metres(q, p) <= SAME_M);

export function addPlace(f: Favourites, p: FavPlace): Favourites {
  if (placeAt(f, p) || f.places.length >= MAX_PLACES) return f;
  return { ...f, places: [...f.places, p] };
}

export const removePlace = (f: Favourites, id: string): Favourites => ({ ...f, places: f.places.filter((p) => p.id !== id) });

export function renamePlace(f: Favourites, id: string, name: string): Favourites {
  const n = name.trim().slice(0, 60);
  return n ? { ...f, places: f.places.map((p) => (p.id === id ? { ...p, name: n } : p)) } : f;
}

/** A name for a new place from the nearest place names around it (Kartverket): "Rundtinden" or "Ved Rundtinden". */
export function defaultPlaceName(near: { name: string; metres: number }[]): string {
  const best = [...near].sort((a, b) => a.metres - b.metres)[0];
  if (!best) return 'Mitt sted';
  return best.metres <= 200 ? best.name : `Ved ${best.name}`;
}

/** One forecast step for the place summary (from MET's steps, with the snow worked out). */
export interface DayStep {
  time: number;
  /** Length of the precipitation period from `time`, h (0 = none given). */
  hours: number;
  temp: number;
  wind: number;
  gust?: number;
  /** New snow over the period, cm, and the part of the precipitation that falls as rain, mm. */
  snowCm: number;
  rainMm: number;
}

export interface DaySummary {
  tMin: number;
  tMax: number;
  windMax: number;
  gustMax: number | null;
  snowCm: number;
  /** Precipitation that falls as rain, mm. */
  rainMm: number;
}

/**
 * The weather between `from` and `to` (ms). Steps are hourly near and 6-hourly
 * further out; a period that sticks out of the window counts in part. Null
 * when no step falls inside.
 */
export function daySummary(steps: DayStep[], from: number, to: number): DaySummary | null {
  const inside = steps.filter((s) => s.time >= from && s.time < to);
  if (!inside.length) return null;
  let snowCm = 0, rainMm = 0;
  for (const s of steps) {
    if (s.hours <= 0) continue;
    const end = s.time + s.hours * 3_600_000;
    const part = (Math.min(end, to) - Math.max(s.time, from)) / (end - s.time);
    if (part <= 0) continue;
    snowCm += s.snowCm * part;
    rainMm += s.rainMm * part;
  }
  const gusts = inside.flatMap((s) => (s.gust != null ? [s.gust] : []));
  return {
    tMin: Math.min(...inside.map((s) => s.temp)),
    tMax: Math.max(...inside.map((s) => s.temp)),
    windMax: Math.max(...inside.map((s) => s.wind)),
    gustMax: gusts.length ? Math.max(...gusts) : null,
    snowCm: Math.round(snowCm * 10) / 10,
    rainMm: Math.round(rainMm * 10) / 10,
  };
}

/** Observations registered after `since` (ms); `time` is Regobs' registration time. */
export const newSince = <T extends { time: number }>(list: T[], since: number | null): T[] =>
  since === null ? [] : list.filter((o) => o.time > since);

/** A favourites group: a region (starred, or holding saved places) with its places, or the places outside all regions (`region` null). */
export interface FavGroup {
  region: number | null;
  starred: boolean;
  places: FavPlace[];
}

/**
 * Places under the region they lie in (`regionOf`), so the list reads region by
 * region. Starred regions without places are groups too. Places by name within
 * a group; the groups in the order of `order` (the region list's sort), with
 * places outside all regions last.
 */
export function groupFavourites(f: Favourites, regionOf: (p: FavPlace) => number | null, order: (a: number, b: number) => number): FavGroup[] {
  const groups = new Map<number | null, FavGroup>();
  const group = (region: number | null) => {
    let g = groups.get(region);
    if (!g) groups.set(region, (g = { region, starred: region !== null && f.regions.includes(region), places: [] }));
    return g;
  };
  for (const id of f.regions) group(id);
  for (const p of f.places) group(regionOf(p)).places.push(p);
  for (const g of groups.values()) g.places.sort((a, b) => a.name.localeCompare(b.name, 'nb'));
  return [...groups.values()].sort((a, b) => (a.region === null ? 1 : b.region === null ? -1 : order(a.region, b.region)));
}
