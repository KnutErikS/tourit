/**
 * Latitude/longitude (EUREF89/WGS84) to UTM zone 33 (EPSG:25833) east/north,
 * metres: the grid Norge i bilder's links use for all of Norway (ui/basemap.ts).
 * Krüger's series to the sixth power of the longitude offset: well under a metre
 * across Norway, more than enough for a map view.
 *
 * Pure: no imports, so `node --test` can load it.
 */

const A = 6378137.0;
const F = 1 / 298.257222101;
const E2 = F * (2 - F);
const EP2 = E2 / (1 - E2);
const K0 = 0.9996;
const LON0 = (15 * Math.PI) / 180;
const RAD = Math.PI / 180;

export function toUtm33(lat: number, lng: number): { x: number; y: number } {
  const phi = lat * RAD, lam = lng * RAD;
  const sin = Math.sin(phi), cos = Math.cos(phi), tan = Math.tan(phi);
  const N = A / Math.sqrt(1 - E2 * sin * sin);
  const T = tan * tan, C = EP2 * cos * cos, a = cos * (lam - LON0);
  const M = A * ((1 - E2 / 4 - (3 * E2 ** 2) / 64 - (5 * E2 ** 3) / 256) * phi
    - ((3 * E2) / 8 + (3 * E2 ** 2) / 32 + (45 * E2 ** 3) / 1024) * Math.sin(2 * phi)
    + ((15 * E2 ** 2) / 256 + (45 * E2 ** 3) / 1024) * Math.sin(4 * phi)
    - ((35 * E2 ** 3) / 3072) * Math.sin(6 * phi));
  const x = K0 * N * (a + ((1 - T + C) * a ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * EP2) * a ** 5) / 120) + 500000;
  const y = K0 * (M + N * tan * ((a * a) / 2 + ((5 - T + 9 * C + 4 * C * C) * a ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * EP2) * a ** 6) / 720));
  return { x, y };
}

/** norgeibilder.no showing the box (south-west and north-east corners). */
export function norgeIBilderUrl(sw: { lat: number; lng: number }, ne: { lat: number; lng: number }): string {
  // The box's corners in zone 33; a box far from 15° E is slightly rotated there, so take all four.
  const c = [toUtm33(sw.lat, sw.lng), toUtm33(sw.lat, ne.lng), toUtm33(ne.lat, sw.lng), toUtm33(ne.lat, ne.lng)];
  const r = (v: number) => Math.round(v);
  const xs = c.map((p) => p.x), ys = c.map((p) => p.y);
  return `https://norgeibilder.no/?wkid=25833&is3d=false&xmin=${r(Math.min(...xs))}&xmax=${r(Math.max(...xs))}&ymin=${r(Math.min(...ys))}&ymax=${r(Math.max(...ys))}`;
}
