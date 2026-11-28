import * as L from 'leaflet';
import { map } from '../map';
import { state } from '../state';
import { coordSource, setCoordDistance } from './coords';
import { km } from './format';
import { currentPosition, onPositionChange } from './locate';
import { PHONE } from './sheet';

/**
 * Distances from the picked point, three ways:
 *
 * - Mouse: hovering draws a dashed line from the point to the cursor, with the
 *   distance beside the cursor.
 * - Touch (no hover): the ruler button in the point chip shows a crosshair in
 *   the middle of the visible map; pan the map to measure from the point to it.
 * - Your position: while it is shown, a dashed blue line runs from you to the
 *   point and the chip says "1,8 km fra deg".
 *
 * Nothing is shown while drawing a route (taps there add route points, and the
 * route shows its own distances).
 */

const HOVER = window.matchMedia('(hover: hover) and (pointer: fine)');
/** Closer to the pin than this (px), the hover line is hidden: the pin itself is under the cursor. */
const NEAR_PX = 12;
const INK = '#0b1220';
const ME_BLUE = '#2a7de1';

let isDrawing: () => boolean = () => false;
/** Touch measuring (crosshair) is on. */
let measuring = false;

/** "45 m", "850 m", "1,2 km", "34 km". */
export function distanceText(m: number): string {
  if (m < 100) return `${Math.round(m)} m`;
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return km(m);
}

/** A dashed, non-interactive line that is created on first use and removed when hidden. */
function dashedLine(color: string, dash: string) {
  let line: L.Polyline | null = null;
  return {
    show(a: L.LatLng, b: L.LatLng): void {
      if (line) line.setLatLngs([a, b]);
      else line = L.polyline([a, b], { color, weight: 2, opacity: 0.85, dashArray: dash, interactive: false }).addTo(map);
    },
    hide(): void {
      line?.remove();
      line = null;
    },
  };
}

/* ---------- mouse: hover ---------- */

const hoverLine = dashedLine(INK, '5 6');
let hoverTip: L.Tooltip | null = null;

function hideHover(): void {
  hoverLine.hide();
  hoverTip?.remove();
  hoverTip = null;
}

function onMouseMove(e: L.LeafletMouseEvent): void {
  const from = state.picked?.ll;
  if (!HOVER.matches || measuring || !from || isDrawing()) return hideHover();
  if (map.latLngToContainerPoint(from).distanceTo(e.containerPoint) < NEAR_PX) return hideHover();
  const text = distanceText(map.distance(from, e.latlng));
  hoverLine.show(from, e.latlng);
  if (hoverTip) hoverTip.setLatLng(e.latlng).setContent(text);
  else
    hoverTip = L.tooltip({ permanent: true, direction: 'right', offset: [14, 0], className: 'measure-tip', interactive: false })
      .setLatLng(e.latlng)
      .setContent(text)
      .addTo(map);
}

/* ---------- touch: crosshair ---------- */

const crossLine = dashedLine(INK, '5 6');
let cross: HTMLElement | null = null;

function crossEl(): HTMLElement {
  if (cross) return cross;
  cross = L.DomUtil.create('div', 'measure-cross', map.getContainer());
  cross.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4v11M20 25v11M4 20h11M25 20h11"/><circle cx="20" cy="20" r="2.5"/></svg>
    <div class="mc-label"><b class="mc-dist"></b><button type="button" class="mc-x" aria-label="Avslutt måling" title="Avslutt måling">×</button></div>`;
  L.DomEvent.disableClickPropagation(cross);
  cross.querySelector('.mc-x')!.addEventListener('click', () => setMeasuring(false));
  return cross;
}

/** Middle of the map you can see: on phones the bottom sheet covers the lower part. */
function visibleCentre(): L.Point {
  const size = map.getSize();
  let bottom = size.y;
  const panel = document.getElementById('panel');
  if (PHONE.matches && panel && !document.body.classList.contains('panel-hidden')) {
    const top = panel.getBoundingClientRect().top - map.getContainer().getBoundingClientRect().top;
    if (top > 0) bottom = Math.min(bottom, top);
  }
  return L.point(size.x / 2, Math.max(60, bottom / 2));
}

function drawCross(from: L.LatLng | null): void {
  if (!measuring || !from || isDrawing()) {
    crossLine.hide();
    if (cross) cross.hidden = true;
    return;
  }
  const at = visibleCentre();
  const to = map.containerPointToLatLng(at);
  const el = crossEl();
  el.hidden = false;
  el.style.left = `${at.x}px`;
  el.style.top = `${at.y}px`;
  el.querySelector('.mc-dist')!.textContent = distanceText(map.distance(from, to));
  crossLine.show(from, to);
}

function setMeasuring(on: boolean): void {
  measuring = on;
  if (on) hideHover();
  refreshMeasure();
}

/* ---------- your position ---------- */

const meLine = dashedLine(ME_BLUE, '2 6');

function drawFromYou(from: L.LatLng | null): void {
  const me = currentPosition();
  if (!from || !me || isDrawing()) {
    meLine.hide();
    setCoordDistance('');
    return;
  }
  meLine.show(me.ll, from);
  setCoordDistance(coordSource() === 'pick' ? `${distanceText(map.distance(me.ll, from))} fra deg` : '');
}

/* ---------- all together ---------- */

/** Redraw after the picked point, your position, the route mode or the layout changed. */
export function refreshMeasure(): void {
  const from = state.picked?.ll ?? null;
  if (!from && measuring) measuring = false;
  drawCross(from);
  drawFromYou(from);
  const btn = document.querySelector<HTMLElement>('#coord .c-measure');
  btn?.setAttribute('aria-pressed', String(measuring));
  btn?.classList.toggle('on', measuring);
}

/** The ruler button in the point chip. */
export function toggleMeasure(): void {
  setMeasuring(!measuring && !!state.picked);
}

export function initMeasure(drawing: () => boolean): void {
  isDrawing = drawing;
  map.on('mousemove', onMouseMove);
  map.getContainer().addEventListener('mouseleave', hideHover);
  // Zooming moves the map under a still cursor: start again on the next move.
  map.on('zoomstart', hideHover);
  map.on('move', () => measuring && drawCross(state.picked?.ll ?? null));
  onPositionChange(() => drawFromYou(state.picked?.ll ?? null));
  // The sheet moving up or down moves the middle of the visible map.
  const panel = document.getElementById('panel');
  if (panel) new ResizeObserver(() => measuring && refreshMeasure()).observe(panel);
  window.addEventListener('resize', () => measuring && refreshMeasure());
}
