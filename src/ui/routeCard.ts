import * as L from 'leaflet';
import { DANGER, DNAME } from '../config';
import { ATES, type Ates, type AtesSuggestion, type RouteMeta, suggestAtes } from '../domain/ates';
import { regionAt } from '../domain/geo';
import { matchesProblem } from '../domain/problems';
import { fmtHours, roughHours, SLOPE_LABELS, slopeMetres, steepestPitch } from '../domain/routeCard';
import { summarize, type RiskSample, type TerrainSample } from '../route/risk';
import type { Zone, ZoneSection } from '../route/runout';
import { state } from '../state';
import type { ProfileStats } from '../terrain/elevation';
import type { Region } from '../types';
import { esc, fmtDate } from '../util';
import { todayIso } from './format';
import { infoButton } from './toolInfo';

/**
 * "Rutekort": the route at a glance, at the top of the route page. Length,
 * climb and a rough time; how much of it lies in each slope class and its
 * steepest pitch; which of the day's avalanche problems its steep parts lie
 * in; how much runout it crosses; and the SLABS/Munter verdict, all next to
 * the forecast it was worked out from, flagged when that isn't today's. The
 * detailed boxes below it (runout, SLABS/Munter) are unchanged.
 */

export interface RouteCardInput extends RouteMeta {
  points: L.LatLng[];
  lengthM: number;
  stats: ProfileStats | null;
  /** The terrain along the route (route/risk.ts); null while read, with `terrainErr` if it failed. */
  terrain: (TerrainSample | null)[] | null;
  terrainErr: string;
  runout: ZoneSection[] | null;
  runoutErr: string;
  risk: RiskSample[];
}

/** The ATES class as a small coloured badge: "ATES 2", plus the name unless `short`. */
export function atesBadge(a: Ates, short = false): string {
  const c = ATES[a];
  return `<span class="rt-ates" style="background:${c.color};color:${c.ink}" title="ATES ${a} ${esc(c.name)}">ATES ${a}${short ? '' : ` ${esc(c.name)}`}</span>`;
}

/** Metres in each slope class along the route (under 30° … 45°+); null until the terrain is read. */
function slopeOf(i: RouteCardInput): number[] | null {
  if (!i.terrain || i.terrainErr) return null;
  const samples = i.terrain.flatMap((s) => (s ? [{ d: s.d, msa: s.msa }] : []));
  return samples.length ? slopeMetres(samples, i.lengthM) : null;
}

/** Metres in each runout band; a stretch that is a single test point counts as 10 m (as the runout box). */
function runoutMetres(runout: ZoneSection[]): Record<Zone, number> {
  const len: Record<Zone, number> = { steep: 0, short: 0, medium: 0, long: 0 };
  for (const s of runout) len[s.zone] += Math.max(10, s.to - s.from);
  return len;
}

/** The class suggested from slope and runout (domain/ates.ts); null while either is unknown or failed. */
export function atesSuggestion(i: RouteCardInput): AtesSuggestion | null {
  const slope = slopeOf(i);
  if (!slope || !i.runout || i.runoutErr) return null;
  return suggestAtes(slope, runoutMetres(i.runout));
}

const useBtn = (a: Ates, label: string) => `<button type="button" class="btn rt-use" data-ates-use="${a}">${label}</button>`;

/** The suggestion next to the class: offered when none is set, a warning when the set class is lower. */
function suggestHTML(i: RouteCardInput, s: AtesSuggestion | null): string {
  const why = s ? `<small>${esc(s.why.join(', '))}</small>` : '';
  if (i.ates === undefined) {
    if (!s) return i.terrainErr || i.runoutErr
      ? '<p><small>Terrengklasse (ATES) ikke satt: velg under «Lagre rute».</small></p>'
      : '<p><small>Terrengklasse (ATES) ikke satt. Regner ut et forslag…</small></p>';
    return `<p class="rt-suggest"><span>Forslag</span>${atesBadge(s.ates)}${useBtn(s.ates, 'Bruk forslaget')}</p>`
      + `<p class="rt-suggest-why">${why}<small>Fra bratthet og utløp i kartene. Appen ser ikke skog, terrengfeller eller skredbaner som overlapper. ${infoButton('ates')}</small></p>`;
  }
  if (!s || s.ates === i.ates) return s ? '<p><small>Samme som forslaget fra bratthet og utløp.</small></p>' : '';
  if (s.ates < i.ates) return `<p><small>Forslaget fra bratthet og utløp er ${esc(`ATES ${s.ates}`)}.</small></p>`;
  return `<p class="rt-suggest warn"><span>Kartene tilsier</span>${atesBadge(s.ates)}${useBtn(s.ates, `Bruk ${s.ates}`)}</p>`
    + `<p class="rt-suggest-why">${why}<small>Høyere enn din klasse. Stemmer din, for eksempel fordi ruta går i tett skog?</small></p>`;
}

/**
 * The route's terrain class, variant and note. The class is the user's own
 * (badge marked "din klassifisering"); the app only suggests one, from slope
 * and runout, and warns when the set class is lower than that.
 */
function metaHTML(i: RouteCardInput): string {
  const variant = i.variant ? `<span class="rt-variant">${esc(i.variant)}</span>` : '';
  const own = i.ates !== undefined ? `<p>${atesBadge(i.ates)}<small>din klassifisering</small>${variant}</p>` : variant ? `<p>${variant}</p>` : '';
  const note = i.note ? `<p class="rt-card-note">${esc(i.note)}</p>` : '';
  return `<div class="rt-card-meta">${own}${suggestHTML(i, atesSuggestion(i))}${note}</div>`;
}

/** Slope class colours, as the steepness map's order (yellow, orange, red, purple). */
const SLOPE_COLORS = ['var(--chip)', '#f5cc12', '#f28a1a', '#d92b20', '#7b2fbe'];
const STEEP = 30;

const fmtLen = (m: number) =>
  m >= 10_000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : m >= 1000 ? `${(m / 1000).toFixed(2).replace('.', ',')} km` : `${Math.round(m)} m`;
const fmtM = (m: number | null | undefined) => (m == null ? '–' : `${Math.round(m).toLocaleString('nb-NO')} m`);

/** The regions the route goes through, in order, with their warning for the day. */
function regionsAlong(i: RouteCardInput): Region[] {
  const lls = i.terrain ? i.terrain.flatMap((s) => (s ? [s.ll] : [])) : i.points;
  const seen: Region[] = [];
  for (const ll of lls) {
    const r = regionAt(state.regions, ll);
    if (r && !seen.includes(r)) seen.push(r);
  }
  return seen;
}

function forecastLine(i: RouteCardInput): string {
  const regions = regionsAlong(i).filter((r) => r.type === 'A');
  const warned = regions.filter((r) => (r.warn?.level ?? 0) > 0);
  const today = state.date === todayIso();
  const day = esc(fmtDate(state.date));
  if (!warned.length) {
    return `<p class="rt-card-fc none">${regions.length ? `Ingen snøskredvarsel ${day} der ruta går.` : 'Ruta ligger utenfor varslingsregionene.'}</p>`;
  }
  const max = Math.max(...warned.map((r) => r.warn!.level));
  const parts = warned.map((r) => `<b>${r.warn!.level}</b> ${esc(r.name)}`).join(', ');
  return `<p class="rt-card-fc${today ? '' : ' old'}"><span class="rt-card-lv" style="background:${DANGER[max]};${max >= 4 ? 'color:#fff' : ''}">${max}</span>`
    + `<span>Faregrad ${parts} (${esc(DNAME[max].toLowerCase())}) · ${day}${today ? '' : '<br><b>Ikke dagens varsel</b>: velg i dag for å regne på dagens forhold.'}</span></p>`;
}

function cells(i: RouteCardInput): string {
  const c = (label: string, value: string) => `<div><span>${label}</span><b>${value}</b></div>`;
  const s = i.stats;
  return `<div class="rt-stats rt-card-cells">
      ${c('Lengde', fmtLen(i.lengthM))}
      ${c('Opp', s ? '↑ ' + fmtM(s.ascent) : '–')}
      ${c('Ned', s ? '↓ ' + fmtM(s.descent) : '–')}
      ${c('Høyeste', s ? fmtM(s.max) : '–')}
      ${c('Ca. tid', s ? fmtHours(roughHours(i.lengthM, s.ascent)) : '–')}
    </div>`;
}

function slopeHTML(i: RouteCardInput): string {
  if (i.terrainErr) return `<p class="rsub">Fikk ikke lest terrenget langs ruta (${esc(i.terrainErr)}).</p>`;
  if (!i.terrain) return '<p class="rsub">Leser terrenget langs ruta…</p>';
  const samples = i.terrain.flatMap((s) => (s ? [{ d: s.d, msa: s.msa }] : []));
  if (!samples.length) return '';
  const m = slopeMetres(samples, i.lengthM);
  const total = m.reduce((a, b) => a + b, 0) || 1;
  const steep = m[1] + m[2] + m[3] + m[4];
  const top = steepestPitch(samples)!;
  const bar = m.map((v, k) => (v > 0 ? `<i style="flex:${v};background:${SLOPE_COLORS[k]}" title="${SLOPE_LABELS[k]}: ${fmtLen(v)}"></i>` : '')).join('');
  const legend = m.map((v, k) => (k && v > 0 ? `<span><i style="background:${SLOPE_COLORS[k]}"></i>${SLOPE_LABELS[k]} ${fmtLen(v)}</span>` : '')).join('');
  return `<div class="rt-card-slope">
      <p class="rt-card-head"><b>${steep ? fmtLen(steep) : 'Ingenting'}</b> i ${STEEP}°+ terreng (${Math.round((100 * steep) / total)} %) · brattest <b>${Math.round(top.deg)}°</b> ved ${fmtLen(top.d)}</p>
      <div class="rt-card-bar" aria-hidden="true">${bar}</div>
      ${legend ? `<p class="rt-card-legend">${legend}</p>` : ''}
    </div>`;
}

/** Metres of steep route (30°+) that face the way and lie at the height of each of the day's problems. */
function problemsHTML(i: RouteCardInput): string {
  if (!i.terrain) return '';
  const metres = new Map<string, number>();
  let warned = false;
  i.terrain.forEach((s, k) => {
    if (!s) return;
    const w = regionAt(state.regions, s.ll)?.warn;
    if (!w || w.level < 1) return;
    warned = true;
    if (s.msa < STEEP || s.sector == null) return;
    const next = i.terrain!.slice(k + 1).find(Boolean);
    const len = (next ? next.d : i.lengthM) - s.d;
    for (const p of w.problems) {
      if (!matchesProblem(p, s.sector, s.elev)) continue;
      const name = (p.raw.AvalancheProblemTypeName ?? 'Skredproblem').replace(/\s*\(.*\)\s*$/, '');
      metres.set(name, (metres.get(name) ?? 0) + len);
    }
  });
  if (!warned) return '';
  if (!metres.size) return `<li>Ingen av dagens skredproblemer gjelder de bratte (${STEEP}°+) delene av ruta.</li>`;
  return [...metres].sort((a, b) => b[1] - a[1])
    .map(([name, m]) => `<li class="bad"><b>${esc(name)}</b>: ${fmtLen(m)} bratt terreng i utsatt retning og høyde</li>`).join('');
}

const RUNOUT_NAME: Record<Exclude<Zone, 'steep'>, string> = { short: 'kort', medium: 'middels', long: 'langt' };

function runoutLine(i: RouteCardInput): string {
  if (i.runoutErr) return '';
  if (!i.runout) return '<li>Sjekker utløpsområder…</li>';
  const len = runoutMetres(i.runout);
  const sum = len.short + len.medium + len.long;
  if (!sum) return '<li>Ruta går ikke i utløpsområder for snøskred (NVEs kart).</li>';
  const parts = (['short', 'medium', 'long'] as const).filter((z) => len[z] > 0).map((z) => `${RUNOUT_NAME[z]} ${fmtLen(len[z])}`).join(' · ');
  return `<li class="bad"><b>Utløp</b>: ${fmtLen(sum)} der skred fra bratte heng over kan nå (${parts})</li>`;
}

function verdictLine(i: RouteCardInput): string {
  if (!i.terrain || !i.risk.length) return '';
  const s = summarize(i.risk);
  if (!s.levels.length) return '';
  const slabs = s.highM + s.elevatedM
    ? `SLABS ${[s.highM ? `høy ${fmtLen(s.highM)}` : '', s.elevatedM ? `forhøyet ${fmtLen(s.elevatedM)}` : ''].filter(Boolean).join(', ')}`
    : 'SLABS lav hele veien';
  const munter = s.munterM ? `Munter ikke akseptabel ${fmtLen(s.munterM)}` : 'Munter akseptabel hele veien';
  return `<li class="${s.highM || s.munterM ? 'bad' : ''}"><b>Risiko</b>: ${slabs} · ${munter}</li>`;
}

/** The card; '' until the route has two points. */
export function routeCardHTML(i: RouteCardInput): string {
  if (i.points.length < 2) return '';
  const list = [problemsHTML(i), runoutLine(i), verdictLine(i)].filter(Boolean).join('');
  return `<section class="rt-card" aria-label="Rutekort">
      ${metaHTML(i)}
      ${forecastLine(i)}
      ${cells(i)}
      ${slopeHTML(i)}
      ${list ? `<ul class="rt-card-list">${list}</ul>` : ''}
      <p class="wx-src">Bratthet: helningen der ruta går, innen 40 m (Kartverkets terrengmodell). Tid: grovt anslag, 4 km og 400 høydemeter i timen, nedkjøring ikke regnet med. Detaljer under.</p>
    </section>`;
}
