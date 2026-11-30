import * as L from 'leaflet';
import { count } from '../analytics/count';
import { fetchPointWeather } from '../api/met';
import { namesNear } from '../api/stedsnavn';
import { DANGER, DNAME } from '../config';
import {
  addPlace, daySummary, defaultPlaceName, groupFavourites, newSince, NO_FAVOURITES, placeAt, readFavourites, removePlace, renamePlace, toggleRegion,
  type DaySummary, type Favourites, type FavPlace,
} from '../domain/favourites';
import { regionAt } from '../domain/geo';
import { stepSnow } from '../domain/weather';
import { state } from '../state';
import type { Region, Warning } from '../types';
import { $, esc, fmtTime } from '../util';
import { warningsOn } from './dayWarnings';
import { addDays, deg, r1, todayIso } from './format';

/**
 * Favourites at the top of "Alle regioner" (Skredvarsel tab): starred regions
 * and own places, kept on this device only. Places sit under the region they
 * lie in (that region shows even when it isn't starred), and the regions follow
 * the list's sort. A region shows the day's danger level and how it changed
 * from the day before, the observations sent in since your last visit and the
 * week's new snow; a place its height and the weather there over the next 24
 * hours (MET, at the place's height).
 *
 * A region is starred with ★ in its warning; a place is saved from the tapped
 * point ("☆ Lagre stedet"), named after the nearest place name (Kartverket)
 * and renamed in the list.
 */

export interface FavouriteHooks {
  onSelect(r: Region): void;
  onPlace(p: FavPlace): void;
  redraw(): void;
}

const KEY = 'tourit.favourites';
const VISIT_KEY = 'tourit.lastVisit';
/** Back in the app after this long counts as a new visit. */
const VISIT_GAP_MS = 30 * 60_000;
const WX_MAX_AGE = 30 * 60_000;

let hooks: FavouriteHooks | null = null;
let favs: Favourites = NO_FAVOURITES;
/** When the last visit ended (ms), or null on the first visit on this device. */
let since: number | null = null;
let editing: string | null = null;
/** What has been typed while renaming, so a redraw (weather coming in) doesn't lose it. */
let draft: string | null = null;

function load(): void {
  try {
    favs = readFavourites(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    const v = Number(localStorage.getItem(VISIT_KEY));
    since = v > 0 ? v : null;
  } catch {
    favs = NO_FAVOURITES;
  }
}
function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(favs));
  } catch {
    /* storage unavailable: kept for this visit only */
  }
}
function markVisit(): void {
  try {
    localStorage.setItem(VISIT_KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
}

/* ---------- weather at places ---------- */

const weather = new Map<string, { at: number; sum: DaySummary | null } | 'loading' | 'failed'>();

function placeWeather(p: FavPlace): DaySummary | null | 'loading' | 'failed' {
  const key = `${p.lat.toFixed(4)},${p.lng.toFixed(4)},${p.elev ?? ''}`;
  const got = weather.get(key);
  if (got && got !== 'loading' && got !== 'failed' && Date.now() - got.at < WX_MAX_AGE) return got.sum;
  if (got === 'loading') return 'loading';
  if (got === 'failed') return 'failed';
  weather.set(key, 'loading');
  fetchPointWeather(p.lat, p.lng, p.elev)
    .then(({ data }) => {
      const steps = data.steps.map((s) => {
        const snow = stepSnow(s);
        return { time: s.time, hours: s.hours, temp: s.temp, wind: s.wind, gust: s.gust, snowCm: snow.cm, rainMm: Math.max(0, s.precip - snow.mm) };
      });
      const now = Date.now();
      weather.set(key, { at: now, sum: daySummary(steps, now, now + 24 * 3_600_000) });
    })
    .catch(() => {
      count('fail-met');
      weather.set(key, 'failed');
    })
    .finally(() => hooks?.redraw());
  return 'loading';
}

function weatherLine(p: FavPlace): string {
  const w = placeWeather(p);
  if (w === 'loading') return 'henter vær…';
  if (w === 'failed' || !w) return '';
  const bits = [w.tMin === w.tMax ? deg(w.tMin) : `${deg(w.tMin)} til ${deg(w.tMax)}`, `vind opptil ${Math.round(w.windMax)}${w.gustMax != null ? ` (${Math.round(w.gustMax)})` : ''} m/s`];
  if (w.snowCm >= 0.5) bits.push(`${r1(w.snowCm)} cm snø`);
  if (w.rainMm >= 0.5) bits.push(`${r1(w.rainMm)} mm regn`);
  return `neste døgn: ${bits.join(' · ')}`;
}

/* ---------- rows ---------- */

const badge = (l: number) =>
  `<span class="rl-lv" style="${l ? `background:${DANGER[l]};${l >= 4 ? 'color:#fff' : ''}` : ''}" title="${l ? `${l} ${esc(DNAME[l].toLowerCase())}` : 'ikke vurdert'}">${l || '–'}</span>`;

/** "↑ fra 2" when the level went up or down since the day before (both days warned). */
function change(r: Region | null, before: Map<number, Warning> | null): string {
  const now = r?.warn?.level ?? 0, then = r ? before?.get(r.id)?.level ?? 0 : 0;
  if (!now || !then || now === then) return '';
  return `<span class="fav-tag ${now > then ? 'up' : 'down'}">${now > then ? '↑' : '↓'} fra ${then}</span>`;
}

/** Observations in the region sent in since the last visit (only for today, when they are loaded). */
function newObs(r: Region): number {
  if (state.date !== todayIso() || state.obsDate !== state.date) return 0;
  const mine = state.obs.filter((o) => o.ObsLocation?.ForecastRegionTID === r.id || (
    o.ObsLocation?.ForecastRegionTID == null && o.ObsLocation?.Latitude != null && o.ObsLocation.Longitude != null
    && regionAt(state.regions, L.latLng(o.ObsLocation.Latitude, o.ObsLocation.Longitude)) === r));
  return newSince(mine.map((o) => ({ time: Date.parse(o.DtRegTime ?? o.DtObsTime) })), since).length;
}

function regionRow(r: Region, before: Map<number, Warning> | null, starred: boolean): string {
  const n = newObs(r);
  const snow = r.snow7 == null ? '' : r.snow7 >= 0.5 ? `${r1(r.snow7)} cm nysnø 7 d` : 'ingen nysnø 7 d';
  return `<div class="fav-row"><button type="button" class="rl-row fav-main" data-fav-go-region="${r.id}">
      ${badge(r.warn?.level ?? 0)}
      <span class="rl-name"><b>${esc(r.name)}</b><small>${[snow].filter(Boolean).map(esc).join(' · ')}</small></span>
      <span class="fav-tags">${change(r, before)}${n ? `<span class="fav-tag new">${n} ny${n === 1 ? '' : 'e'} obs</span>` : ''}</span>
    </button>
    ${starred
      ? `<button type="button" class="fav-x" data-fav-unstar="${r.id}" aria-label="Fjern ${esc(r.name)} fra favoritter" title="Fjern fra favoritter">✕</button>`
      : `<button type="button" class="fav-x" data-fav-star="${r.id}" aria-label="Stjernemerk ${esc(r.name)}" title="Regionen vises fordi du har lagret steder her. Stjernemerk den for å beholde den uten stedene.">☆</button>`}</div>`;
}

function placeRow(p: FavPlace): string {
  if (editing === p.id) {
    return `<li class="fav-row"><form class="fav-edit" data-fav-rename="${esc(p.id)}">
        <input type="text" name="name" value="${esc(draft ?? p.name)}" maxlength="60" aria-label="Navn på stedet" autocomplete="off">
        <button type="submit" class="btn primary">Lagre</button></form></li>`;
  }
  const wx = state.date === todayIso() ? weatherLine(p) : '';
  return `<li class="fav-row"><button type="button" class="rl-row fav-main fav-place" data-fav-go-place="${esc(p.id)}">
      <span class="fav-pin" aria-hidden="true"></span>
      <span class="rl-name"><b>${esc(p.name)}</b>${p.elev != null ? `<small>${Math.round(p.elev)} moh</small>` : ''}${wx ? `<small>${esc(wx)}</small>` : ''}</span>
    </button>
    <span class="fav-acts"><button type="button" class="fav-x" data-fav-edit="${esc(p.id)}" aria-label="Endre navn på ${esc(p.name)}" title="Endre navn">✎</button>
    <button type="button" class="fav-x" data-fav-remove="${esc(p.id)}" aria-label="Fjern ${esc(p.name)}" title="Fjern stedet">✕</button></span></li>`;
}

/** Each region with its saved places under it. */
function groupsHTML(byId: Map<number, Region>, before: Map<number, Warning> | null, order: (a: Region, b: Region) => number): string {
  const regionOf = (p: FavPlace) => regionAt(state.regions, L.latLng(p.lat, p.lng))?.id ?? null;
  const groups = groupFavourites(favs, regionOf, (a, b) => order(byId.get(a)!, byId.get(b)!))
    .filter((g) => g.region === null || byId.has(g.region));
  return groups.map((g) => {
    const head = g.region === null
      ? '<p class="fav-none">Utenfor varslingsregionene</p>'
      : regionRow(byId.get(g.region)!, before, g.starred);
    return `<li class="fav-group">${head}${g.places.length ? `<ul class="fav-sub">${g.places.map(placeRow).join('')}</ul>` : ''}</li>`;
  }).join('');
}

/** The favourites section at the top of the region list; `order` is the list's sort. */
export function favouritesHTML(order: (a: Region, b: Region) => number): string {
  const byId = new Map(state.regions.map((r) => [r.id, r]));
  if (!favs.places.length && !favs.regions.some((id) => byId.has(id))) {
    return `<section class="fav"><p class="kicker">Mine favoritter</p>
      <p class="rsub">Stjernemerk en region med ☆ øverst i varselet, eller trykk i kartet og velg «☆ Lagre stedet», så ligger de her med faregrad, endring fra dagen før og nytt siden sist.</p></section>`;
  }
  const before = warningsOn(addDays(state.date, -1), () => hooks?.redraw());
  const sinceText = state.date !== todayIso() ? '' : since === null
    ? 'Første besøk på denne enheten: nye observasjoner vises fra neste gang.'
    : `Nye observasjoner siden sist: ${fmtTime(new Date(since).toISOString())}.`;
  return `<section class="fav">
      <p class="kicker">Mine favoritter</p>
      ${sinceText ? `<p class="rsub">${esc(sinceText)}</p>` : ''}
      <ul class="rl-list">${groupsHTML(byId, before, order)}</ul>
    </section>`;
}

/* ---------- starring and saving ---------- */

const isFavRegion = (r: Region) => favs.regions.includes(r.id);

/** ☆/★ next to a region's name in its warning. */
export function starRegionHTML(r: Region): string {
  if (r.type !== 'A') return '';
  const on = isFavRegion(r);
  return `<button type="button" class="fav-star${on ? ' on' : ''}" data-fav-star="${r.id}" aria-pressed="${on}" title="${on ? 'Fjern fra favoritter' : 'Legg til i favoritter'}">${on ? '★' : '☆'}<span>Favoritt</span></button>`;
}

/** "☆ Lagre stedet" under the tapped point, or which saved place it is. */
export function savePlaceHTML(): string {
  const p = state.picked;
  if (!p) return '';
  const saved = placeAt(favs, { lat: p.ll.lat, lng: p.ll.lng });
  return saved
    ? `<p class="rsub fav-saved">★ Lagret som <b>${esc(saved.name)}</b> i favorittene.</p>`
    : `<button type="button" class="btn fav-save" data-fav-save>☆ Lagre stedet</button>`;
}

/** For the star on the map's point chip: whether the picked point is saved (null without a point, or outside Ski). */
export function pickStar(): { saved: boolean; name?: string } | null {
  const p = state.picked;
  if (!p || state.sport !== 'ski') return null;
  const saved = placeAt(favs, { lat: p.ll.lat, lng: p.ll.lng });
  return saved ? { saved: true, name: saved.name } : { saved: false };
}

/** The star on the map's point chip: save the picked point, or remove it when it is saved. */
export function toggleStarAtPick(): void {
  const p = state.picked;
  if (!p) return;
  const saved = placeAt(favs, { lat: p.ll.lat, lng: p.ll.lng });
  if (!saved) return void saveTapped();
  favs = removePlace(favs, saved.id);
  save();
  hooks?.redraw();
}

async function saveTapped(): Promise<void> {
  const p = state.picked;
  if (!p) return;
  const id = `p${Date.now().toString(36)}`;
  const elev = p.terrain?.elev;
  favs = addPlace(favs, { id, name: 'Mitt sted', lat: p.ll.lat, lng: p.ll.lng, ...(elev != null ? { elev: Math.round(elev) } : {}) });
  save();
  count('fav-place');
  hooks?.redraw();
  try {
    const name = defaultPlaceName(await namesNear(p.ll.lat, p.ll.lng));
    // Only if it still has the stand-in name (not renamed in the meantime).
    if (favs.places.find((q) => q.id === id)?.name === 'Mitt sted') {
      favs = renamePlace(favs, id, name);
      save();
      hooks?.redraw();
    }
  } catch {
    /* no network: keep "Mitt sted", it can be renamed */
  }
}

export function initFavourites(h: FavouriteHooks): void {
  hooks = h;
  load();
  markVisit();
  // A new visit after a while in the background: what is new is counted from when it was left.
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      markVisit();
    } else if (hiddenAt && Date.now() - hiddenAt > VISIT_GAP_MS) {
      since = hiddenAt;
      hooks?.redraw();
    }
  });
  window.addEventListener('pagehide', markVisit);

  const el = $('detail');
  el.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const star = t.closest<HTMLElement>('[data-fav-star]')?.dataset.favStar ?? t.closest<HTMLElement>('[data-fav-unstar]')?.dataset.favUnstar;
    if (star) {
      favs = toggleRegion(favs, +star);
      save();
      if (favs.regions.includes(+star)) count('fav-region');
      return hooks?.redraw();
    }
    if (t.closest('[data-fav-save]')) return void saveTapped();
    const goRegion = t.closest<HTMLElement>('[data-fav-go-region]')?.dataset.favGoRegion;
    const r = goRegion ? state.regions.find((x) => String(x.id) === goRegion) : undefined;
    if (r) {
      count('fav-open');
      return hooks?.onSelect(r);
    }
    const goPlace = t.closest<HTMLElement>('[data-fav-go-place]')?.dataset.favGoPlace;
    const place = goPlace ? favs.places.find((p) => p.id === goPlace) : undefined;
    if (place) {
      count('fav-open');
      return hooks?.onPlace(place);
    }
    const edit = t.closest<HTMLElement>('[data-fav-edit]')?.dataset.favEdit;
    if (edit) {
      editing = edit;
      draft = null;
      hooks?.redraw();
      el.querySelector<HTMLInputElement>('.fav-edit input')?.select();
      return;
    }
    const remove = t.closest<HTMLElement>('[data-fav-remove]')?.dataset.favRemove;
    if (remove) {
      favs = removePlace(favs, remove);
      save();
      return hooks?.redraw();
    }
  });
  el.addEventListener('submit', (e) => {
    const form = (e.target as HTMLElement).closest<HTMLFormElement>('[data-fav-rename]');
    if (!form) return;
    e.preventDefault();
    favs = renamePlace(favs, form.dataset.favRename!, (form.elements.namedItem('name') as HTMLInputElement).value);
    save();
    editing = draft = null;
    hooks?.redraw();
  });
  el.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.closest('.fav-edit')) draft = t.value;
  });
}
