import { count } from '../analytics/count';
import { fetchDangerHistory } from '../api/nve';
import { fetchWindHistory } from '../api/openMeteo';
import { DANGER, DNAME } from '../config';
import { dailyWeather, dangerSummary, datesBack, HISTORY_DAYS, type DangerDay, type DayWeather } from '../domain/history';
import { surfaces } from '../domain/wind';
import { state } from '../state';
import type { Region } from '../types';
import { $, esc, isoDate, storedNote } from '../util';
import { arrow, deg, dirName, r1, shortDate } from './format';

/**
 * "Siste 28 dager" in the Skredvarsel tab: a row of coloured squares with the
 * danger level each of the last four weeks (tap one to show that day), and,
 * opened, the weather day by day (new snow, temperature, wind at ridge height)
 * next to the day's level. Levels come from NVE for all regions at once
 * (api/nve.ts); the weather is fetched for the region shown when the table is
 * opened (Open-Meteo, the same model as the lee slopes).
 */

export interface HistoryHooks {
  /** Show another date (a tap on a day). */
  onDate(iso: string): void;
  /** Data came in: draw the tab again. */
  redraw(): void;
}

let hooks: HistoryHooks | null = null;

/** Rows shown before "Vis alle 28 dagene". */
const FEW_ROWS = 7;
/** After a failed fetch, wait this long before trying again (the tab redraws often). */
const RETRY_MS = 60_000;

/**
 * The window shown ends at `anchor`: the date chosen, except when the date lies
 * inside the window already shown (a tap on one of its days), so the row of
 * days stays put while you look through it.
 */
let anchor = '';
function windowEnd(): string {
  const d = state.date;
  if (!anchor || d > anchor || d < datesBack(anchor, HISTORY_DAYS)[0]) anchor = d;
  return anchor;
}

const dangers = new Map<string, { data: Map<number, DangerDay[]>; note: string }>();
const dangerLoading = new Set<string>();
const dangerFailed = new Map<string, { at: number; msg: string }>();

const weather = new Map<string, { days: DayWeather[]; note: string }>();
const wxLoading = new Set<string>();
const wxFailed = new Map<string, { at: number; msg: string }>();

let wxOpen = false;
let showAll = false;

const recentFail = (f: { at: number } | undefined) => !!f && Date.now() - f.at < RETRY_MS;

function needDangers(end: string): void {
  if (dangers.has(end) || dangerLoading.has(end) || recentFail(dangerFailed.get(end))) return;
  dangerLoading.add(end);
  fetchDangerHistory(end)
    .then(({ data, savedAt }) => {
      if (savedAt !== null) count('fail-nve');
      dangers.set(end, { data, note: storedNote(savedAt) });
      dangerFailed.delete(end);
    })
    .catch((e: unknown) => {
      count('fail-nve');
      dangerFailed.set(end, { at: Date.now(), msg: (e as Error)?.message || 'nettverksfeil' });
    })
    .finally(() => {
      dangerLoading.delete(end);
      hooks?.redraw();
    });
}

function needWeather(r: Region, end: string): void {
  const key = `${r.id}:${end}`;
  if (weather.has(key) || wxLoading.has(key) || recentFail(wxFailed.get(key))) return;
  wxLoading.add(key);
  const dates = datesBack(end, HISTORY_DAYS);
  const start = new Date(dates[0] + 'T00:00:00').getTime();
  // Only what has happened: for tomorrow's date, up to now.
  const stop = end >= isoDate(new Date()) ? Date.now() : new Date(end + 'T23:59:59').getTime();
  const c = r.bounds.getCenter();
  fetchWindHistory([{ lat: c.lat, lon: c.lng }], start, stop, key, 'regionWx')
    .then(({ data, savedAt }) => {
      if (savedAt !== null) count('fail-openmeteo');
      const hours = (data[0] ?? []).filter((h) => h.time <= stop);
      weather.set(key, { days: dailyWeather(hours, surfaces(hours).map((s) => s.snowCm), dates), note: storedNote(savedAt) });
      wxFailed.delete(key);
    })
    .catch((e: unknown) => {
      count('fail-openmeteo');
      wxFailed.set(key, { at: Date.now(), msg: (e as Error)?.message || 'nettverksfeil' });
    })
    .finally(() => {
      wxLoading.delete(key);
      hooks?.redraw();
    });
}

const levelText = (l: number) => (l ? `${l} ${DNAME[l].toLowerCase()}` : 'ingen varsel');
const badge = (l: number) =>
  `<span class="hist-lv" style="${l ? `background:${DANGER[l]};${l >= 4 ? 'color:#fff' : ''}` : ''}">${l || '–'}</span>`;

function strip(days: DangerDay[]): string {
  const cells = days.map((d) => {
    const label = `${shortDate(d.date)}: ${levelText(d.level)}`;
    const sel = d.date === state.date;
    return `<button type="button" class="hist-day${d.level ? '' : ' none'}${sel ? ' sel' : ''}" data-hist-date="${d.date}"`
      + ` style="${d.level ? `background:${DANGER[d.level]}` : ''}" title="${esc(label)}" aria-label="${esc(label)}" aria-pressed="${sel}"></button>`;
  });
  return `<div class="hist-strip" role="group" aria-label="Faregrad de siste ${HISTORY_DAYS} dagene. Trykk på en dag for å se varselet.">${cells.join('')}</div>`
    + `<div class="hist-axis"><span>${esc(shortDate(days[0].date))}</span><span>${esc(shortDate(days.at(-1)!.date))}</span></div>`;
}

function table(days: DangerDay[], wx: DayWeather[], note: string): string {
  const level = new Map(days.map((d) => [d.date, d.level]));
  const today = isoDate(new Date());
  const rows = [...wx].reverse();
  const shown = showAll ? rows : rows.slice(0, FEW_ROWS);
  const snowSum = wx.reduce((a, d) => a + d.snowCm, 0);
  const body = shown.map((d) => {
    if (!d.hours) return `<tr><td>${esc(shortDate(d.date))}</td><td colspan="3" class="empty">ingen værdata</td><td>${badge(level.get(d.date) ?? 0)}</td></tr>`;
    const part = d.date === today && d.hours < 24 ? ' <small>så langt</small>' : '';
    const wind = `${Math.round(d.windMax)}${d.windFrom != null ? ` ${arrow(d.windFrom)} ${dirName(d.windFrom)}` : ''}`;
    return `<tr><td>${esc(shortDate(d.date))}${part}</td>`
      + `<td>${d.snowCm >= 0.5 ? r1(d.snowCm) : d.precipMm >= 0.5 ? '<small>regn</small>' : '–'}</td>`
      + `<td>${d.tMax != null ? `${deg(d.tMax)} / ${deg(d.tMin!)}` : '–'}</td>`
      + `<td>${wind}</td><td>${badge(level.get(d.date) ?? 0)}</td></tr>`;
  }).join('');
  const more = rows.length > FEW_ROWS
    ? `<button type="button" class="linkbtn" data-hist-all>${showAll ? 'Vis færre dager' : `Vis alle ${rows.length} dagene`}</button>`
    : '';
  return `${note ? `<p class="rsub">${esc(note.replace(/ · $/, '.'))}</p>` : ''}
    <table class="sp-tab hist-tab">
      <thead><tr><th>Dag</th><th title="Nysnø, cm">Nysnø</th><th title="Høyeste og laveste temperatur">Temp.</th><th title="Sterkeste vind, m/s, og retningen den mest kom fra">Vind</th><th>Fare</th></tr></thead>
      <tbody>${body}</tbody>
    </table>
    ${more}
    <p class="rsub">Til sammen ca. ${Math.round(snowSum)} cm nysnø på ${HISTORY_DAYS} dager.</p>
    <p class="wx-src">Været er modellert (Open-Meteo, ICON) i ca. 1500 moh (850 hPa) midt i regionen, ikke målt. Nysnø regnes på samme måte som for lesidene. Faregrad fra varsom.no.</p>`;
}

/** The history section for a region in the Skredvarsel tab ('' for regions without warnings). */
export function historyHTML(r: Region): string {
  if (r.type !== 'A' || !state.date) return '';
  const end = windowEnd();
  const dates = datesBack(end, HISTORY_DAYS);
  const h = dangers.get(end);
  let head: string;
  let days: DangerDay[];
  if (h) {
    days = h.data.get(r.id) ?? dates.map((date) => ({ date, level: 0 }));
    const s = dangerSummary(days);
    const sum = s.rated
      ? `Høyeste ${levelText(s.max)} · ${s.atLeast3} ${s.atLeast3 === 1 ? 'dag' : 'dager'} på 3 eller mer`
      : 'Ingen varsler i perioden (sesongen starter 1. desember).';
    head = `${strip(days)}<p class="rsub">${esc(h.note)}${esc(sum)}</p>`;
  } else {
    needDangers(end);
    days = dates.map((date) => ({ date, level: 0 }));
    const f = dangerFailed.get(end);
    head = `<p class="rsub">${f ? `Fikk ikke hentet varslene for de siste ukene (${esc(f.msg)}).` : 'Henter varslene for de siste fire ukene…'}</p>`;
  }
  let wxBody = '';
  if (wxOpen) {
    const key = `${r.id}:${end}`;
    const w = weather.get(key);
    if (w) wxBody = table(days, w.days, w.note);
    else {
      needWeather(r, end);
      const f = wxFailed.get(key);
      wxBody = `<p class="rsub">${f ? `Fikk ikke hentet været (${esc(f.msg)}).` : 'Henter været for de siste fire ukene…'}</p>`;
    }
  }
  return `<section class="hist">
      <p class="kicker">Siste ${HISTORY_DAYS} dager</p>
      ${head}
      <details class="ws hist-wx"${wxOpen ? ' open' : ''}><summary>Vær og faregrad dag for dag</summary><div>${wxBody}</div></details>
    </section>`;
}

export function initHistory(h: HistoryHooks): void {
  hooks = h;
  // The Skredvarsel tab's content is redrawn often: listen on its container.
  $('detail').addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const day = t.closest<HTMLElement>('[data-hist-date]')?.dataset.histDate;
    if (day) {
      count('warn-history-day');
      if (day !== state.date) hooks?.onDate(day);
      return;
    }
    if (t.closest('[data-hist-all]')) {
      showAll = !showAll;
      return hooks?.redraw();
    }
    const summary = t.closest('.hist-wx > summary');
    if (summary) {
      e.preventDefault(); // drawn open or closed from wxOpen, so the state survives redraws
      wxOpen = !wxOpen;
      if (wxOpen) count('warn-history-wx');
      hooks?.redraw();
    }
  });
}
