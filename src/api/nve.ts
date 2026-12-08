import * as L from 'leaflet';
import { NVE_API } from '../config';
import { dangerDays, datesBack, HISTORY_DAYS, type DangerDay, type NveSimpleRaw } from '../domain/history';
import { parseProblem } from '../domain/problems';
import { seasonDay, type NveDetailRaw, type SeasonDay, type SeasonMonth } from '../domain/season';
import type { LatLngTuple, NveRegionRaw, NveRegionSummaryRaw, Region, Warning } from '../types';
import { type Fetched, storedCopy, withStored } from '../offline/dataCache';
import { getJson, isoDate } from '../util';

/** All forecast regions with polygons. Warnings are attached later. Stored for use without network. */
export async function fetchRegions(): Promise<Region[]> {
  const { data } = await withStored('regions', 'all', () =>
    getJson<NveRegionRaw[]>(`${NVE_API}/Region/0`).catch((e) => {
      throw new Error('Regioner: ' + (e as Error).message);
    }),
  );
  return data
    .map((d) => {
      const rings = (d.Polygon ?? []).map((s) =>
        String(s)
          .trim()
          .split(/\s+/)
          .map((pair) => pair.split(',').map(Number))
          .filter((p): p is LatLngTuple => p.length === 2 && p.every(Number.isFinite)),
      );
      return {
        id: d.Id,
        name: d.Name,
        type: d.TypeName,
        rings,
        warn: null,
        bounds: L.latLngBounds(rings.flat()),
      } satisfies Region;
    })
    .filter((r) => r.rings.length);
}

/**
 * Warnings for one date (YYYY-MM-DD), keyed by region id. The answer is stored
 * on the device; without network the stored one comes back with `savedAt`.
 */
export async function fetchWarnings(date: string): Promise<Fetched<Map<number, Warning>>> {
  const { data, savedAt } = await withStored('warnings', date, () =>
    // Language 1 = Norwegian. no-cache: a refetch must not get a stale copy from the HTTP cache.
    getJson<NveRegionSummaryRaw[]>(`${NVE_API}/RegionSummary/Detail/1/${date}/${date}`, { cache: 'no-cache' }).catch((e) => {
      throw new Error('Varsler: ' + (e as Error).message);
    }),
  );
  return { data: parseWarnings(data, date), savedAt };
}

function parseWarnings(data: NveRegionSummaryRaw[], date: string): Map<number, Warning> {
  const byId = new Map<number, Warning>();
  for (const reg of data) {
    const list = reg.AvalancheWarningList ?? [];
    const w = list.find((x) => String(x.ValidFrom ?? '').slice(0, 10) === date) ?? list[0];
    if (!w) continue;
    // 1–5 only: anything else (a new code, a typo) would index past DNAME/DANGER and throw.
    const level = parseInt(String(w.DangerLevel), 10);
    byId.set(reg.Id, {
      level: level >= 1 && level <= 5 ? level : 0,
      problems: (w.AvalancheProblems ?? []).map(parseProblem),
      w,
    });
  }
  return byId;
}

/**
 * The danger level every region had on each of the HISTORY_DAYS days ending with
 * `end` (YYYY-MM-DD), from NVE's short warnings: one request for all regions
 * (about 0.5 MB). Stored on the device per end date.
 */
export async function fetchDangerHistory(end: string): Promise<Fetched<Map<number, DangerDay[]>>> {
  const dates = datesBack(end, HISTORY_DAYS);
  const { data, savedAt } = await withStored('dangers', end, async () => {
    const raw = await getJson<{ Id: number; AvalancheWarningList?: NveSimpleRaw[] }[]>(
      `${NVE_API}/RegionSummary/Simple/1/${dates[0]}/${end}`,
    ).catch((e) => {
      throw new Error('Varselhistorikk: ' + (e as Error).message);
    });
    // Only the levels are kept (the texts would make the stored copy ten times bigger).
    return raw.map((r) => [r.Id, dangerDays(r.AvalancheWarningList ?? [], dates)] as [number, DangerDay[]]);
  });
  return { data: new Map(data), savedAt };
}

/**
 * One region's full warnings for (part of) a month, cut down to what the season
 * overview needs (domain/season.ts). A whole month that is over is taken from the
 * device when stored there: old warnings don't change. The current month is
 * fetched again (stored copy without network).
 */
export async function fetchSeasonMonth(regionId: number, m: SeasonMonth): Promise<Fetched<SeasonDay[]>> {
  const key = `${regionId}:${m.from}:${m.to}`;
  if (m.whole && m.to < isoDate(new Date())) {
    const stored = await storedCopy<SeasonDay[]>('season', key);
    if (stored) return { data: stored.data, savedAt: null };
  }
  return withStored('season', key, async () => {
    const raw = await getJson<NveDetailRaw[]>(`${NVE_API}/AvalancheWarningByRegion/Detail/${regionId}/1/${m.from}/${m.to}`).catch((e) => {
      throw new Error('Sesongen: ' + (e as Error).message);
    });
    return raw.flatMap((w) => seasonDay(w) ?? []);
  });
}
