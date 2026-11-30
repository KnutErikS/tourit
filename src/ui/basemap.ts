import { count } from '../analytics/count';
import { norgeIBilderUrl } from '../domain/utm33';
import { map, setBasemap, type Basemap } from '../map';
import { syncBasemap3D } from '../three/view3d';
import { $ } from '../util';

/**
 * "Bakgrunnskart" in the Kartlag tab: Kartverket's topo map or the Sentinel-2
 * satellite mosaic (map.ts, config.ts). Remembered on the device; shared for
 * all sports. Plus a link that opens the map view in Norge i bilder: its aerial
 * photos need a token that Kartverket only gives Norge digitalt partners, so
 * they can't be a layer here.
 */

const KEY = 'tourit.basemap';

function apply(b: Basemap): void {
  setBasemap(b);
  syncBasemap3D();
  for (const el of document.querySelectorAll<HTMLElement>('[data-base]')) el.setAttribute('aria-checked', String(el.dataset.base === b));
}

/** Keep the Norge i bilder link on the map view (a real link, so it opens from the Home-screen app too). */
function syncNibLink(): void {
  const b = map.getBounds();
  $<HTMLAnchorElement>('nib-link').href = norgeIBilderUrl(b.getSouthWest(), b.getNorthEast());
}

export function initBasemap(): void {
  syncNibLink();
  map.on('moveend', syncNibLink);
  $('nib-link').addEventListener('click', () => count('norge-i-bilder'));
  let stored: Basemap = 'topo';
  try {
    if (localStorage.getItem(KEY) === 'satellite') stored = 'satellite';
  } catch {
    /* storage unavailable */
  }
  apply(stored);
  $('base-switch').addEventListener('click', (e) => {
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
}
