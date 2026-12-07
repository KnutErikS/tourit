import { NVE_HYDRO_LAYER } from '../config';
import { PARAM, parseGauges, stationKey, type GaugeNow, type NveGaugeRaw } from '../domain/riverLevel';
import { GAUGES } from '../domain/rivers';
import { type Fetched, withStored } from '../offline/dataCache';
import { getJson } from '../util';

/**
 * The latest stage and discharge at the kayak rivers' gauges, from NVE's
 * hydrology map layer: one request for all of them (about 70 rows). NVE updates
 * most gauges hourly. The answer is stored on the device; without network the
 * stored one comes back with `savedAt`.
 */

const FIELDS = ['regine_area', 'main_no', 'point_no', 'param_key', 'version_no', 'dt_last_data_time', 'last_data_value', 'last_data_change'];

export async function fetchGauges(): Promise<Fetched<Map<string, GaugeNow>>> {
  const keys = Object.keys(GAUGES).map((id) => `'${stationKey(id)}'`).join(',');
  const params = new URLSearchParams({
    where: `compound_key_12 IN (${keys}) AND param_key IN (${PARAM.h},${PARAM.q})`,
    outFields: FIELDS.join(','),
    returnGeometry: 'false',
    f: 'json',
  });
  const { data, savedAt } = await withStored('gauges', 'all', async () => {
    // no-cache: a refetch must not get a stale copy from the HTTP cache.
    const res = await getJson<{ features?: { attributes: NveGaugeRaw }[]; error?: { message?: string } }>(
      `${NVE_HYDRO_LAYER}/query?${params}`,
      { cache: 'no-cache' },
    ).catch((e) => {
      throw new Error('Vannføring: ' + (e as Error).message);
    });
    // ArcGIS answers 200 with an error object when the query fails.
    if (res.error || !res.features) throw new Error('Vannføring: ' + (res.error?.message || 'uventet svar fra NVE'));
    return res.features.map((f) => f.attributes);
  });
  return { data: parseGauges(data), savedAt };
}
