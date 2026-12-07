import * as L from 'leaflet';
import type { LevelStatus } from '../domain/riverLevel';
import type { GaugeUnit, RiverSection } from '../domain/rivers';
import { map } from '../map';
import { cluster, type Cluster } from './cluster';
import { placePopupClearOfPanel } from './popupPlacement';

/**
 * The Kajakk map: each river section as a round marker at its put-in, coloured
 * by how the gauge compares with the guide's levels (grey without a reading),
 * with the discharge at the gauge inside, m³/s (also where the colour comes from
 * the stage, as on Sjoa: a stage of 350,78 m says little on a map). A dashed ring
 * marks a gauge on another river; a faded marker an old reading.
 * Clusters are rounded squares, so their count isn't read as a reading.
 * The section that is open in the list also gets its take-out and a dashed line
 * between them (a straight line: the river itself winds).
 *
 * Always on the map while Kajakk is chosen (main.ts adds and removes the layer).
 * As for the ice observations (layers/ice.ts): below CLUSTER_UNTIL_ZOOM markers
 * closer than CLUSTER_PX share a badge in the colour of the best among them (tap
 * to zoom in), markers are reused, and one with its popup open is kept.
 */
export const kayakLayer = L.layerGroup();

export interface KayakItem {
  section: RiverSection;
  status: LevelStatus | null;
  /** Discharge at the gauge, m³/s, shown in the marker. */
  q: number | null;
  indirect: boolean;
  old: boolean;
}

const posOf = (i: KayakItem) => ({ lat: i.section.put[1], lng: i.section.put[2] });
const RANK: Record<LevelStatus, number> = { good: 4, low: 3, high: 2, over: 1, under: 0 };

export const CLUSTER_UNTIL_ZOOM = 10;
const CLUSTER_PX = 34;

const markers = new Map<string, { marker: L.Marker; html: string }>();
const icon = (html: string, size: number) => L.divIcon({ className: 'kk-hit', html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
let route: L.LayerGroup | null = null;

let items: KayakItem[] = [];
let selected: string | null = null;
let popupFn: (item: KayakItem) => HTMLElement = () => document.createElement('div');

/** 4,2 · 37 (m³/s) or 2,35 (m). */
export const readingText = (v: number, unit: GaugeUnit) =>
  (unit === 'h' ? v.toFixed(2) : v < 9.95 ? v.toFixed(1) : String(Math.round(v))).replace('.', ',');
export const UNIT_TEXT: Record<GaugeUnit, string> = { q: 'm³/s', h: 'm' };

export function drawKayakMarkers(list: KayakItem[], sel: string | null, popup: (item: KayakItem) => HTMLElement): void {
  items = list;
  selected = sel;
  popupFn = popup;
  cached = null;
  refresh();
  drawRoute();
}

map.on('zoomend', () => map.hasLayer(kayakLayer) && refresh());
kayakLayer.on('add', () => {
  refresh();
  drawRoute();
});

let cached: { key: string; clusters: Cluster<KayakItem>[] } | null = null;
function clustersAt(zoom: number): Cluster<KayakItem>[] {
  const key = `${zoom}|${selected}`;
  if (cached?.key === key) return cached.clusters;
  const at = (i: KayakItem) => L.CRS.EPSG3857.latLngToPoint(L.latLng(posOf(i).lat, posOf(i).lng), zoom);
  const clusters = cluster(items.filter((i) => i.section.id !== selected), at, CLUSTER_PX);
  const sel = items.find((i) => i.section.id === selected);
  if (sel) {
    const p = at(sel);
    clusters.push({ items: [sel], x: p.x, y: p.y });
  }
  cached = { key, clusters };
  return clusters;
}

function refresh(): void {
  if (!map.hasLayer(kayakLayer)) return;
  const zoom = map.getZoom();
  const keep = new Set<string>();
  if (zoom >= CLUSTER_UNTIL_ZOOM) {
    for (const it of items) single(it, keep);
  } else {
    for (const c of clustersAt(zoom)) {
      const ll = L.CRS.EPSG3857.pointToLatLng(L.point(c.x, c.y), zoom);
      if (c.items.length === 1) single(c.items[0], keep);
      else group(c, ll, zoom, keep);
    }
  }
  for (const [id, { marker }] of markers) {
    if (keep.has(id) || marker.isPopupOpen()) continue;
    marker.remove();
    markers.delete(id);
  }
}

function single(it: KayakItem, keep: Set<string>): void {
  const id = it.section.id;
  keep.add(id);
  const sel = id === selected;
  const t = it.q != null ? readingText(it.q, 'q') : '';
  const cls = `kk lv-${it.status ?? 'none'}${it.indirect ? ' ind' : ''}${it.old ? ' old' : ''}${sel ? ' sel' : ''}`;
  const html = `<div class="${cls}"><b>${t || '–'}</b></div>`;
  const s = it.section;
  const title = `${s.river}${s.section ? ` (${s.section})` : ''}${t ? ` · ${t} m³/s` : ''}`;
  const size = 30;
  const known = markers.get(id);
  if (!known) {
    const { lat, lng } = posOf(it);
    const marker = L.marker([lat, lng], { icon: icon(html, size), title, alt: title, bubblingMouseEvents: false, zIndexOffset: sel ? 500 : 0 });
    marker.on('click', () => placePopupClearOfPanel(marker)); // before bindPopup: runs before the popup pans the map
    // Looked up on every open, so the popup shows the latest reading.
    marker.bindPopup(() => popupFn(items.find((i) => i.section.id === id) ?? it), { maxWidth: 300, autoPanPadding: [16, 16] });
    marker.addTo(kayakLayer);
    markers.set(id, { marker, html });
  } else if (known.html !== html) {
    known.marker.options.title = title;
    known.marker.setIcon(icon(html, size));
    known.marker.setZIndexOffset(sel ? 500 : 0);
    known.html = html;
  }
}

function group(c: Cluster<KayakItem>, ll: L.LatLng, zoom: number, keep: Set<string>): void {
  const id = `cl:${zoom}:${c.items[0].section.id}`;
  keep.add(id);
  const n = c.items.length;
  const known = c.items.flatMap((i) => (i.status ? [i.status] : []));
  const best = known.length ? known.reduce((a, b) => (RANK[b] > RANK[a] ? b : a)) : 'none';
  const size = n < 10 ? 26 : 32;
  const html = `<div class="kk-cl lv-${best}" style="width:${size}px;height:${size}px"><b>${n}</b></div>`;
  const had = markers.get(id);
  if (had) {
    had.marker.setLatLng(ll);
    if (had.html !== html) {
      had.marker.setIcon(icon(html, size + 6));
      had.html = html;
    }
    return;
  }
  const good = c.items.filter((i) => i.status === 'good').length;
  const label = `${n} elvestrekninger${good ? `, ${good} med bra vannføring` : ''}. Trykk for å zoome inn.`;
  const marker = L.marker(ll, { icon: icon(html, size + 6), title: label, alt: label, bubblingMouseEvents: false, zIndexOffset: 100 });
  marker.on('click', () => {
    const bounds = L.latLngBounds(c.items.map((i) => [posOf(i).lat, posOf(i).lng] as [number, number]));
    const fit = map.getBoundsZoom(bounds.pad(0.2));
    map.flyTo(bounds.getCenter(), Math.min(CLUSTER_UNTIL_ZOOM + 1, Math.max(zoom + 2, fit)));
  });
  marker.addTo(kayakLayer);
  markers.set(id, { marker, html });
}

/** The open section: its take-out and a dashed line from the put-in. */
function drawRoute(): void {
  route?.remove();
  route = null;
  const it = items.find((i) => i.section.id === selected);
  if (!it || !map.hasLayer(kayakLayer)) return;
  const { put, take } = it.section;
  route = L.layerGroup([
    L.polyline([[put[1], put[2]], [take[1], take[2]]], { className: 'kk-line', interactive: false }),
    L.circleMarker([take[1], take[2]], { radius: 5, className: 'kk-take', interactive: true }).bindTooltip(`Utsett: ${take[0]}`),
  ]).addTo(kayakLayer);
}

export function closeKayakPopup(): void {
  map.closePopup();
}
