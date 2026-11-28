import * as L from 'leaflet';
import { map } from '../map';
import { clearCoord, coordSource, showCoord } from './coords';
import { setStatus } from './status';
import { count } from '../analytics/count';

/**
 * "Min posisjon": a button that shows your position as a blue dot with an
 * accuracy circle, and keeps the map centred on you until you drag the map.
 * When the device knows which way it points (compass), or which way you are
 * moving (GPS), the dot becomes an arrow pointing that way.
 *
 * Button cycle: off → on + following → (drag map) on → tap: follow again → tap: off.
 * Tapping the dot picks that point, like tapping the map; tapping it again
 * (pin still under the dot) removes the point (see main.ts).
 */

const ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="8"/></svg>';

const FOLLOW_ZOOM = 13;

let watchId: number | null = null;
let following = false;
let firstFix = false;
let marker: L.Marker | null = null;
let circle: L.Circle | null = null;
let button: HTMLAnchorElement | null = null;
let onPick: (ll: L.LatLng) => void = () => {};

/** Heading in degrees clockwise from north of the screen's top (or of travel, from GPS); null while unknown. */
let heading: number | null = null;
/** Rotation shown on the arrow: smoothed and unwrapped, so 359° → 1° turns 2°, not back round. */
let shownRot: number | null = null;
/** A compass reading has arrived; GPS course is then ignored. */
let compassSeen = false;
let frame = 0;

const ARROW =
  '<svg class="me-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 19.5 20.5 12 16.5 4.5 20.5Z"/></svg>';

/** Your position as shown on the map (null while position is off). */
export interface Position {
  ll: L.LatLng;
  /** m */
  accuracy: number;
}
const listeners: ((pos: Position | null) => void)[] = [];

export function currentPosition(): Position | null {
  return marker ? { ll: marker.getLatLng(), accuracy: circle?.getRadius() ?? 0 } : null;
}

/** Called on every new position fix, and with null when position is turned off. */
export function onPositionChange(fn: (pos: Position | null) => void): void {
  listeners.push(fn);
}

function updateButton(): void {
  if (!button) return;
  const on = watchId !== null;
  button.classList.toggle('on', on);
  button.classList.toggle('follow', on && following);
  const label = !on ? 'Vis min posisjon' : following ? 'Skjul min posisjon' : 'Følg min posisjon';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.setAttribute('aria-pressed', String(on));
}

function onPosition(p: GeolocationPosition): void {
  const ll = L.latLng(p.coords.latitude, p.coords.longitude);
  const acc = p.coords.accuracy;
  if (!marker) {
    marker = L.marker(ll, {
      icon: L.divIcon({ className: '', html: `<div class="me">${ARROW}</div>`, iconSize: [20, 20], iconAnchor: [10, 10] }),
      zIndexOffset: 1000,
      title: 'Din posisjon',
      keyboard: false,
    }).addTo(map);
    marker.on('click', () => {
      if (!marker) return;
      const at = marker.getLatLng();
      onPick(at);
      showCoord('position', at.lat, at.lng, circle?.getRadius());
    });
    circle = L.circle(ll, { radius: acc, pane: 'regions', color: '#2a7de1', weight: 1, opacity: 0.6, fillColor: '#2a7de1', fillOpacity: 0.12, interactive: false }).addTo(map);
  } else {
    marker.setLatLng(ll);
    circle?.setLatLng(ll).setRadius(acc);
  }
  // No compass: fall back to the direction of travel while moving.
  const { heading: course, speed } = p.coords;
  if (!compassSeen && course != null && !Number.isNaN(course) && (speed ?? 0) > 0.8) setHeading(course);
  else drawHeading();
  // Coordinate chip: show own position on the first fix, then keep it live
  // unless the user has picked another point since.
  if (firstFix || coordSource() === 'position') showCoord('position', ll.lat, ll.lng, acc);
  if (following) {
    if (firstFix) map.setView(ll, Math.max(map.getZoom(), FOLLOW_ZOOM));
    else map.panTo(ll);
  }
  firstFix = false;
  const pos = currentPosition();
  listeners.forEach((fn) => fn(pos));
}

/** Show your position in the coordinate chip again (e.g. after the picked point is removed). No-op while position is off. */
export function showPositionCoord(): void {
  if (!marker) return;
  const at = marker.getLatLng();
  showCoord('position', at.lat, at.lng, circle?.getRadius());
}

const norm = (d: number): number => ((d % 360) + 360) % 360;

function screenAngle(): number {
  return screen.orientation?.angle ?? Number((window as { orientation?: number }).orientation ?? 0);
}

function setHeading(h: number): void {
  heading = norm(h);
  if (!frame) frame = requestAnimationFrame(drawHeading);
}

/** Turn the arrow toward `heading`, easing out compass jitter. */
function drawHeading(): void {
  frame = 0;
  const el = marker?.getElement()?.querySelector<HTMLElement>('.me');
  if (!el) return;
  el.classList.toggle('dir', heading !== null);
  if (heading === null) {
    shownRot = null;
    return;
  }
  if (shownRot === null) shownRot = heading;
  else {
    const diff = norm(heading - shownRot + 180) - 180;
    shownRot += Math.abs(diff) < 0.5 ? diff : diff * 0.35;
    if (Math.abs(diff) >= 0.5) frame = requestAnimationFrame(drawHeading);
  }
  el.style.transform = `rotate(${shownRot}deg)`;
}

/** iPhone: webkitCompassHeading. Android/Chrome: absolute alpha (counter-clockwise from north). */
function onOrientation(e: DeviceOrientationEvent): void {
  const ios = (e as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading;
  let h: number | null = null;
  if (typeof ios === 'number' && ios >= 0) h = ios;
  else if (e.absolute && e.alpha !== null) h = 360 - e.alpha;
  if (h === null) return;
  compassSeen = true;
  setHeading(h + screenAngle());
}

/** Start listening to the compass. Must run inside the button's click: iOS asks for permission then. */
function startCompass(): void {
  const listen = () => {
    const absolute = 'ondeviceorientationabsolute' in window;
    window.addEventListener(absolute ? 'deviceorientationabsolute' : 'deviceorientation', onOrientation as EventListener);
  };
  const D = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<PermissionState> } | undefined;
  if (!D) return;
  if (typeof D.requestPermission === 'function') {
    D.requestPermission()
      .then((r) => r === 'granted' && listen())
      .catch(() => {}); // no compass: the GPS course still turns the arrow while moving
  } else listen();
}

function stopCompass(): void {
  window.removeEventListener('deviceorientationabsolute', onOrientation as EventListener);
  window.removeEventListener('deviceorientation', onOrientation as EventListener);
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  heading = shownRot = null;
  compassSeen = false;
}

function onError(e: GeolocationPositionError): void {
  const msg =
    e.code === e.PERMISSION_DENIED
      ? 'Appen har ikke tilgang til posisjonen din. Gi tilgang i nettleserens innstillinger for nettstedet.'
      : e.code === e.TIMEOUT
        ? 'Fant ikke posisjonen din i tide. Prøv igjen, gjerne utendørs.'
        : 'Posisjonen din er ikke tilgjengelig akkurat nå.';
  setStatus(msg, 'err');
  // Keep trying on timeouts / temporary failures; stop only when access is denied.
  if (e.code === e.PERMISSION_DENIED) stop();
}

function start(): void {
  if (!('geolocation' in navigator)) {
    setStatus('Denne nettleseren kan ikke vise posisjon.', 'err');
    return;
  }
  following = true;
  firstFix = true;
  startCompass();
  watchId = navigator.geolocation.watchPosition(onPosition, onError, {
    enableHighAccuracy: true,
    maximumAge: 10_000,
    timeout: 30_000,
  });
  updateButton();
}

function stop(): void {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  following = false;
  stopCompass();
  marker?.remove();
  circle?.remove();
  marker = circle = null;
  clearCoord('position');
  updateButton();
  listeners.forEach((fn) => fn(null));
}

function onButton(): void {
  if (watchId === null) {
    count('locate');
    return start();
  }
  if (!following) {
    following = true;
    if (marker) map.setView(marker.getLatLng(), Math.max(map.getZoom(), FOLLOW_ZOOM));
    return updateButton();
  }
  stop();
}

const LocateControl = L.Control.extend({
  onAdd(): HTMLElement {
    const bar = L.DomUtil.create('div', 'leaflet-bar locctl');
    bar.innerHTML = `<a href="#" role="button">${ICON}</a>`;
    L.DomEvent.disableClickPropagation(bar);
    button = bar.querySelector('a');
    button!.addEventListener('click', (e) => {
      e.preventDefault();
      onButton();
    });
    updateButton();
    return bar;
  },
});

export function initLocate(pick: (ll: L.LatLng) => void): void {
  onPick = pick;
  new LocateControl({ position: 'topright' }).addTo(map);
  // Dragging the map yourself stops following (the dot stays).
  map.on('dragstart', () => {
    if (following) {
      following = false;
      updateButton();
    }
  });
}
