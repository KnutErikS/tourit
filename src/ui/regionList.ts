import { count } from '../analytics/count';
import { fetchWarnings } from '../api/nve';
import { DANGER, DNAME } from '../config';
import { state } from '../state';
import type { Region, Warning } from '../types';
import { $, esc, fmtDate } from '../util';
import { addDays, r1, todayIso, weekday } from './format';

/**
 * "Alle regioner" in the Skredvarsel tab: every forecast region with the
 * chosen day's danger level, the next day's (once NVE has published it), the
 * day's avalanche problems and the new snow over the last 7 days (850 hPa,
 * the same model as the lee slopes; main.ts loadWind). Sorted by danger, new
 * snow or name. Shown when no region is selected, and from a link above a
 * region's warning; picking a region in the list shows its warning.
 */

export interface RegionListHooks {
  /** A region was picked in the list: select it and show it on the map. */
  onSelect(r: Region): void;
  redraw(): void;
}

let hooks: RegionListHooks | null = null;
type Sort = 'danger' | 'snow' | 'name';
let sort: Sort = 'danger';
/** The list was opened from a region's warning; it closes again when another region is selected. */
let openedFor: Region | null | undefined;

const next = new Map<string, Map<number, Warning> | 'loading' | 'failed'>();

/** The next day's warnings, fetched once per date (NVE answers level 0 until it is published). */
function nextDay(date: string): Map<number, Warning> | null {
  const d = addDays(date, 1);
  if (d > addDays(todayIso(), 1)) return null;
  const got = next.get(d);
  if (got instanceof Map) return got;
  if (!got) {
    next.set(d, 'loading');
    fetchWarnings(d)
      .then(({ data }) => next.set(d, data))
      .catch(() => next.set(d, 'failed'))
      .finally(() => hooks?.redraw());
  }
  return null;
}

/** Show the list: when nothing is selected, or when opened from a region's warning. */
export function showingList(): boolean {
  if (!state.selected) return true;
  if (openedFor !== undefined && openedFor !== state.selected) openedFor = undefined;
  return openedFor !== undefined;
}

/** The link above a region's warning that opens the list. */
export const listLinkHTML = () => '<button type="button" class="linkbtn rl-back" data-rl-open>‹ Alle regioner</button>';

const badge = (l: number, cls = 'rl-lv') =>
  `<span class="${cls}" style="${l ? `background:${DANGER[l]};${l >= 4 ? 'color:#fff' : ''}` : ''}" title="${l ? `${l} ${esc(DNAME[l].toLowerCase())}` : 'ikke vurdert'}">${l || '–'}</span>`;

const problemNames = (w: Warning | null) =>
  [...new Set((w?.problems ?? []).map((p) => (p.raw.AvalancheProblemTypeName ?? '').replace(/\s*\(.*\)\s*$/, '')).filter(Boolean))].join(', ');

function snowText(r: Region): string {
  if (r.snow7 === undefined) return '<span class="empty">…</span>';
  if (r.snow7 === null) return '–';
  return r.snow7 >= 0.5 ? `${r1(r.snow7)} cm` : '0';
}

export function regionListHTML(): string {
  const date = state.date;
  const regions = state.regions.filter((r) => r.type === 'A');
  if (!regions.length) return '<p class="empty">Henter varslingsregionene…</p>';
  const tomorrow = nextDay(date);
  const level = (r: Region) => r.warn?.level ?? 0;
  const byName = (a: Region, b: Region) => a.name.localeCompare(b.name, 'nb');
  const list = [...regions].sort(
    sort === 'name' ? byName
      : sort === 'snow' ? (a, b) => (b.snow7 ?? -1) - (a.snow7 ?? -1) || byName(a, b)
      : (a, b) => level(b) - level(a) || (b.snow7 ?? -1) - (a.snow7 ?? -1) || byName(a, b),
  );
  const rated = regions.filter((r) => level(r) > 0);
  const max = rated.reduce((m, r) => Math.max(m, level(r)), 0);
  const nextLabel = addDays(date, 1) === addDays(todayIso(), 1) ? 'I morgen' : weekday(addDays(date, 1));
  const anyNext = !!tomorrow && regions.some((r) => (tomorrow.get(r.id)?.level ?? 0) > 0);
  const rows = list.map((r) => {
    const t = anyNext ? tomorrow!.get(r.id)?.level ?? 0 : null;
    const probs = problemNames(r.warn);
    return `<li><button type="button" class="rl-row${r === state.selected ? ' sel' : ''}" data-rl-region="${r.id}">
        ${badge(level(r))}
        <span class="rl-name"><b>${esc(r.name)}</b>${probs ? `<small>${esc(probs)}</small>` : ''}</span>
        <span class="rl-next">${t === null ? '' : badge(t, 'rl-lv mini')}</span>
        <span class="rl-snow">${snowText(r)}</span>
      </button></li>`;
  }).join('');
  const summary = rated.length
    ? `${rated.length} regioner varslet · høyeste ${max} ${DNAME[max].toLowerCase()}`
    : 'Ingen regioner har varsel denne dagen.';
  return `<section class="rl">
      <div class="surf-top">
        <p class="kicker">Alle regioner · ${esc(fmtDate(date))}</p>
        <label class="ctrl"><span>Sorter</span><select id="rl-sort">
          <option value="danger"${sort === 'danger' ? ' selected' : ''}>Faregrad</option>
          <option value="snow"${sort === 'snow' ? ' selected' : ''}>Nysnø</option>
          <option value="name"${sort === 'name' ? ' selected' : ''}>Navn</option>
        </select></label>
      </div>
      <p class="rsub">${esc(summary)}. Trykk på en region for hele varselet, eller i kartet for et bestemt sted.</p>
      <div class="rl-cols" aria-hidden="true"><span></span><span></span><span>${anyNext ? esc(nextLabel) : ''}</span><span>Nysnø 7 d</span></div>
      <ul class="rl-list">${rows}</ul>
      <p class="wx-src">Faregrad fra varsom.no. Nysnø: modellert (Open-Meteo, ICON) i ca. 1500 moh midt i regionen, siste 7 døgn.</p>
    </section>`;
}

export function initRegionList(h: RegionListHooks): void {
  hooks = h;
  const el = $('detail');
  el.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-rl-open]')) {
      count('warn-regions');
      openedFor = state.selected;
      $('tab-warn').scrollTop = 0;
      return hooks?.redraw();
    }
    const id = t.closest<HTMLElement>('[data-rl-region]')?.dataset.rlRegion;
    const r = id ? state.regions.find((x) => String(x.id) === id) : undefined;
    if (r) {
      count('warn-region-pick');
      openedFor = undefined;
      hooks?.onSelect(r);
    }
  });
  el.addEventListener('change', (e) => {
    const t = e.target as HTMLSelectElement;
    if (t.id !== 'rl-sort') return;
    sort = t.value === 'snow' || t.value === 'name' ? t.value : 'danger';
    if (sort !== 'danger') count(sort === 'snow' ? 'warn-regions-snow' : 'warn-regions-name');
    hooks?.redraw();
  });
}
