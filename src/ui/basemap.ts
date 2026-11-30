import { count } from '../analytics/count';
import { setBasemap, type Basemap } from '../map';
import { syncBasemap3D } from '../three/view3d';
import { $ } from '../util';

/**
 * "Bakgrunnskart" in the Kartlag tab: Kartverket's topo map or the Sentinel-2
 * satellite mosaic (map.ts, config.ts). Remembered on the device; shared for
 * all sports.
 */

const KEY = 'tourit.basemap';

function apply(b: Basemap): void {
  setBasemap(b);
  syncBasemap3D();
  for (const el of document.querySelectorAll<HTMLElement>('[data-base]')) el.setAttribute('aria-checked', String(el.dataset.base === b));
}

export function initBasemap(): void {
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
