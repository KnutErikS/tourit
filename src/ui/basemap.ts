import * as L from 'leaflet';
import { count } from '../analytics/count';
import { norgeIBilderUrl } from '../domain/utm33';
import { map, setBasemap, type Basemap } from '../map';
import { syncBasemap3D } from '../three/view3d';

/**
 * The base map button at the top of the map's right-hand column: a menu with
 * Kartverket's topo map or the Sentinel-2 satellite mosaic (map.ts, config.ts),
 * each with a small preview, and a link that opens the map view in Norge i
 * bilder (its aerial photos need a token that Kartverket only gives Norge
 * digitalt partners, so they can't be a layer here). The choice is remembered on
 * the device and shared by all sports; the 3D view follows it.
 */

const KEY = 'tourit.basemap';
const LABEL = 'Bakgrunnskart';
const ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2.5 8 12 13l9.5-5Z"/><path d="m2.5 12 9.5 5 9.5-5"/><path d="m2.5 16 9.5 5 9.5-5"/></svg>';
/** One tile over Jotunheimen (zoom 11) from each source, as the preview. */
const PREVIEW: Record<Basemap, string> = {
  topo: 'https://cache.kartverket.no/v1/wmts/1.0.0/topo/default/webmercator/11/575/1071.png',
  satellite: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/11/575/1071.jpg',
};
const NAME: Record<Basemap, string> = { topo: 'Topografisk', satellite: 'Satellitt' };

let btn: HTMLAnchorElement;
let menu: HTMLElement;
let nib: HTMLAnchorElement;

function apply(b: Basemap): void {
  setBasemap(b);
  syncBasemap3D();
  for (const el of menu.querySelectorAll<HTMLElement>('[data-base]')) el.setAttribute('aria-checked', String(el.dataset.base === b));
}

/** Keep the Norge i bilder link on the map view (a real link, so it opens from the Home-screen app too). */
function syncNibLink(): void {
  const b = map.getBounds();
  nib.href = norgeIBilderUrl(b.getSouthWest(), b.getNorthEast());
}

function setOpen(open: boolean): void {
  menu.hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
  btn.classList.toggle('on', open);
  if (open) syncNibLink();
}

const BaseControl = L.Control.extend({
  onAdd(): HTMLElement {
    const bar = L.DomUtil.create('div', 'leaflet-bar basectl');
    const choice = (b: Basemap) =>
      `<button type="button" role="radio" data-base="${b}" aria-checked="false"><img src="${PREVIEW[b]}" alt="" loading="lazy" width="64" height="64"><span>${NAME[b]}</span></button>`;
    bar.innerHTML = `<a href="#" role="button" aria-haspopup="dialog" aria-expanded="false" aria-label="${LABEL}" title="${LABEL}">${ICON}</a>
      <div class="base-menu" role="dialog" aria-label="${LABEL}" hidden>
        <p class="kicker">${LABEL}</p>
        <div class="base-choices" role="radiogroup" aria-label="${LABEL}">${choice('topo')}${choice('satellite')}</div>
        <p class="desc">Satellitt: skyfritt Sentinel-2-bilde fra 2024, mest sommer, 10 m oppløsning. Godt for fjell, bre, ur og skog; uskarpt nær inn og viser ikke dagens snø. Krever nett.</p>
        <a class="btn base-nib" href="https://norgeibilder.no/" target="_blank" rel="noopener">Åpne utsnittet i Norge i bilder ↗</a>
        <p class="desc">Skarpe flyfoto av hele landet, også eldre årganger. Kartverket gir bare Norge digitalt-partene lov til å vise dem i egne kart, så de åpnes på norgeibilder.no.</p>
      </div>`;
    L.DomEvent.disableClickPropagation(bar);
    L.DomEvent.disableScrollPropagation(bar);
    btn = bar.querySelector('a')!;
    menu = bar.querySelector('.base-menu')!;
    nib = bar.querySelector('.base-nib')!;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      setOpen(menu.hidden !== false); // hidden can also be "until-found"
    });
    menu.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-base]')?.dataset.base;
      if (b !== 'topo' && b !== 'satellite') return;
      apply(b);
      if (b === 'satellite') count('layer-satellite');
      try {
        localStorage.setItem(KEY, b);
      } catch {
        /* not remembered */
      }
    });
    nib.addEventListener('click', () => count('norge-i-bilder'));
    return bar;
  },
});

export function initBasemap(): void {
  const control = new BaseControl({ position: 'topright' }).addTo(map);
  // First in the column, right under the zoom buttons (which phones hide).
  const el = control.getContainer()!, corner = el.parentElement!;
  corner.insertBefore(el, corner.querySelector('.leaflet-control-zoom')?.nextSibling ?? corner.firstChild);

  let stored: Basemap = 'topo';
  try {
    if (localStorage.getItem(KEY) === 'satellite') stored = 'satellite';
  } catch {
    /* storage unavailable */
  }
  apply(stored);
  map.on('moveend', () => !menu.hidden && syncNibLink());
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !(e.target as Element).closest('.basectl')) setOpen(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) {
      setOpen(false);
      btn.focus();
    }
  });
}
