import { count } from '../analytics/count';
import { fetchSeasonMonth } from '../api/nve';
import { DANGER, DIRS, DNAME } from '../config';
import { seasonMonths, seasonRange, seasonStats, type SeasonDay, type SeasonRange } from '../domain/season';
import { state } from '../state';
import type { Region } from '../types';
import { $, esc, storedNote } from '../util';
import { shortDate } from './format';

/**
 * "Sesongen så langt" in the Skredvarsel tab, under the last 28 days: a
 * calendar with the region's danger level every day since 1 December (tap a
 * day to show it), the highest level and the days at 3 or more, how the days
 * spread over the levels, which avalanche problems came up most, and how often
 * each aspect was exposed. Between seasons it shows the last one. Fetched month
 * by month when opened (api/nve.ts); finished months are kept on the device.
 */

export interface SeasonHooks {
  redraw(): void;
}

let hooks: SeasonHooks | null = null;
let open = false;
const RETRY_MS = 60_000;

interface Loaded {
  months: Map<string, SeasonDay[]>;
  pending: Set<string>;
  failed: Map<string, { at: number; msg: string }>;
  stored: number | null;
}
/** Per region and range. */
const seasons = new Map<string, Loaded>();

function need(r: Region, range: SeasonRange): Loaded {
  const key = `${r.id}:${range.from}:${range.to}`;
  let s = seasons.get(key);
  if (!s) seasons.set(key, (s = { months: new Map(), pending: new Set(), failed: new Map(), stored: null }));
  for (const m of seasonMonths(range)) {
    const f = s.failed.get(m.month);
    if (s.months.has(m.month) || s.pending.has(m.month) || (f && Date.now() - f.at < RETRY_MS)) continue;
    s.pending.add(m.month);
    const mine = s;
    fetchSeasonMonth(r.id, m)
      .then(({ data, savedAt }) => {
        if (savedAt !== null) {
          count('fail-nve');
          mine.stored = Math.min(mine.stored ?? Infinity, savedAt);
        }
        mine.months.set(m.month, data);
        mine.failed.delete(m.month);
      })
      .catch((e: unknown) => {
        count('fail-nve');
        mine.failed.set(m.month, { at: Date.now(), msg: (e as Error)?.message || 'nettverksfeil' });
      })
      .finally(() => {
        mine.pending.delete(m.month);
        hooks?.redraw();
      });
  }
  return s;
}

const monthName = (month: string) => new Date(month + '-15T12:00:00').toLocaleDateString('nb-NO', { month: 'short' }).replace('.', '');

function calendar(range: SeasonRange, byDate: Map<string, number>): string {
  const rows = seasonMonths(range).map((m) => {
    const days = +m.to.slice(8) - +m.from.slice(8) + 1, first = +m.from.slice(8);
    const cells: string[] = [];
    for (let d = 1; d <= 31; d++) {
      const date = `${m.month}-${String(d).padStart(2, '0')}`;
      if (d < first || d >= first + days) {
        cells.push('<span class="cal-x"></span>');
        continue;
      }
      const l = byDate.get(date);
      const label = `${shortDate(date)}: ${l ? `${l} ${DNAME[l].toLowerCase()}` : l === 0 ? 'ingen varsel' : 'ikke hentet ennå'}`;
      const sel = date === state.date;
      cells.push(`<button type="button" class="cal-d${l ? '' : ' none'}${sel ? ' sel' : ''}" data-hist-date="${date}"${l ? ` style="background:${DANGER[l]}"` : ''} title="${esc(label)}" aria-label="${esc(label)}"></button>`);
    }
    return `<span class="cal-m">${esc(monthName(m.month))}</span>${cells.join('')}`;
  });
  return `<div class="cal" role="group" aria-label="Faregrad hver dag i sesongen. Trykk på en dag for å se varselet.">${rows.join('')}</div>`;
}

/** A rose with each aspect's petal as long as the number of days it was exposed. */
function aspectRose(counts: number[], size = 132): string {
  const c = size / 2, R = c - 14, r0 = 8;
  const max = Math.max(1, ...counts);
  let s = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Utsatte himmelretninger i sesongen">`;
  s += `<circle cx="${c}" cy="${c}" r="${R}" style="fill:none;stroke:var(--line)"/><circle cx="${c}" cy="${c}" r="${R / 2}" style="fill:none;stroke:var(--line);stroke-dasharray:2 3"/>`;
  for (let k = 0; k < 8; k++) {
    const rad = r0 + ((R - r0) * counts[k]) / max;
    const a0 = ((k * 45 - 20 - 90) * Math.PI) / 180, a1 = ((k * 45 + 20 - 90) * Math.PI) / 180;
    const P = (r: number, a: number) => `${(c + r * Math.cos(a)).toFixed(1)},${(c + r * Math.sin(a)).toFixed(1)}`;
    s += `<path d="M${P(r0, a0)} L${P(rad, a0)} A${rad},${rad} 0 0 1 ${P(rad, a1)} L${P(r0, a1)} Z" style="fill:var(--accent);fill-opacity:${(0.35 + (0.65 * counts[k]) / max).toFixed(2)}"><title>${DIRS[k]}: ${counts[k]} dager</title></path>`;
    const la = ((k * 45 - 90) * Math.PI) / 180;
    s += `<text x="${(c + (R + 8) * Math.cos(la)).toFixed(1)}" y="${(c + (R + 8) * Math.sin(la) + 3).toFixed(1)}" text-anchor="middle" font-size="9" font-family="IBM Plex Mono, monospace" style="fill:var(--muted)">${DIRS[k]}</text>`;
  }
  return s + '</svg>';
}

function body(r: Region, range: SeasonRange): string {
  const s = need(r, range);
  const months = seasonMonths(range);
  const days = months.flatMap((m) => s.months.get(m.month) ?? []);
  const byDate = new Map(days.map((d) => [d.date, d.level]));
  const got = months.filter((m) => s.months.has(m.month)).length;
  const failed = [...s.failed.values()];
  const progress = got < months.length
    ? `<p class="rsub">${failed.length && !s.pending.size ? `Fikk ikke hentet hele sesongen (${esc(failed[0].msg)}). ` : ''}${s.pending.size ? `Henter sesongen… ${got} av ${months.length} måneder.` : ''}</p>`
    : '';
  const st = seasonStats(days);
  const note = s.stored !== null ? `<p class="rsub">${esc(storedNote(s.stored).replace(/ · $/, '.'))}</p>` : '';
  if (!st.rated) return `${progress}${note}${got ? calendar(range, byDate) : ''}${got === months.length ? '<p class="empty">Ingen varsler for regionen i denne perioden.</p>' : ''}`;

  const dist = [1, 2, 3, 4, 5].filter((l) => st.byLevel[l])
    .map((l) => `<span style="flex:${st.byLevel[l]};background:${DANGER[l]};${l >= 4 ? 'color:#fff' : ''}" title="${l} ${esc(DNAME[l].toLowerCase())}: ${st.byLevel[l]} dager">${st.byLevel[l]}</span>`).join('');
  const probs = st.problems.slice(0, 6).map((p) => {
    const [name, kind] = p.type.split(/\s*(?=\()/);
    return `<li><span>${esc(name)}${kind ? ` <small>${esc(kind)}</small>` : ''}</span><i style="width:${Math.round((100 * p.days) / st.rated)}%"></i><b>${p.days} d</b></li>`;
  }).join('');
  const order = st.aspects.map((n, k) => ({ n, k })).sort((a, b) => b.n - a.n);
  const roseText = st.aspectDays
    ? `Dager hver himmelretning var med i et skredproblem, av ${st.aspectDays} dager med retning oppgitt. Mest: <b>${DIRS[order[0].k]}</b> (${order[0].n}) · minst: <b>${DIRS[order[7].k]}</b> (${order[7].n}).`
    : '';
  return `${progress}${note}
    ${calendar(range, byDate)}
    <p class="season-sum">Høyeste: <b>${st.max} ${esc(DNAME[st.max].toLowerCase())}</b> (${st.maxDays} ${st.maxDays === 1 ? 'dag' : 'dager'}) · <b>${st.atLeast3}</b> dager på 3 eller mer · ${st.rated} dager med varsel</p>
    <div class="season-dist" aria-label="Dager per faregrad">${dist}</div>
    ${probs ? `<p class="kicker">Skredproblemer</p><ul class="season-probs">${probs}</ul>` : ''}
    ${roseText ? `<p class="kicker">Utsatte himmelretninger</p><div class="season-rose">${aspectRose(st.aspects)}<p class="rsub">${roseText}</p></div>` : ''}
    <p class="wx-src">Fra varsom.no (NVE). Et skredproblem teller én dag uansett hvor mange ganger det står i varselet.</p>`;
}

/** The season section for a region in the Skredvarsel tab ('' for regions without warnings). */
export function seasonHTML(r: Region): string {
  if (r.type !== 'A' || !state.date) return '';
  const range = seasonRange(state.date);
  const title = `${range.previous ? 'Forrige sesong' : 'Sesongen så langt'} (${range.label})`;
  return `<details class="ws season"${open ? ' open' : ''}><summary>${esc(title)}</summary><div>${open ? body(r, range) : ''}</div></details>`;
}

export function initSeason(h: SeasonHooks): void {
  hooks = h;
  $('detail').addEventListener('click', (e) => {
    if (!(e.target as HTMLElement).closest('.season > summary')) return;
    e.preventDefault(); // drawn open or closed from `open`, so it stays that way when the tab redraws
    open = !open;
    if (open) count('warn-season');
    hooks?.redraw();
  });
}
