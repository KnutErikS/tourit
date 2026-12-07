import { count } from '../analytics/count';
import { sildreUrl } from '../config';
import { DEAD_READING_MS, sectionNow, STATUS_NAME, STATUS_RANK, type GaugeNow, type LevelStatus, type SectionNow } from '../domain/riverLevel';
import { AREAS, GAUGES, RIVERS, type Levels, type RiverSection } from '../domain/rivers';
import { closeKayakPopup, drawKayakMarkers, readingText, UNIT_TEXT, type KayakItem } from '../layers/kayak';
import { map } from '../map';
import { state } from '../state';
import { $, esc } from '../util';
import { km } from './format';
import { Nearby } from './spotList';

/**
 * The Kajakk tab: whitewater sections in eastern Norway (domain/rivers.ts) with
 * the latest reading at their NVE gauge against the levels the guide gives:
 * best first, by area, nearest you or by name; all, only those with good water
 * now, or those in the map view. Each opens to the gauge, the level bar, put-in
 * and take-out and a short note. Also keeps the markers (layers/kayak.ts) in step.
 */

export interface KayakHooks {
  /** "Mer" in a map popup: open the Kajakk tab (then openSection is called). */
  onDetails(id: string): void;
  onShowOnMap(p: { lat: number; lng: number }, bounds: [[number, number], [number, number]]): void;
  onWeather(p: { lat: number; lng: number }): void;
}

let hooks: KayakHooks | null = null;
let gauges = new Map<string, GaugeNow>();
/** Shown above the list: loading, a stored copy or a failure ('' when fresh). */
let status = 'Henter vannføring fra NVE…';
let loaded = false;
let openId: string | null = null;
type Sort = 'best' | 'area' | 'near' | 'name';
let sort: Sort = 'best';
type Filter = 'all' | 'good' | 'view';
let filter: Filter = 'all';

const nearby = new Nearby(() => renderKayak(), 'listen er sortert etter vannføring', () => state.sport === 'kayak');

const putOf = (s: RiverSection) => ({ lat: s.put[1], lng: s.put[2] });
const title = (s: RiverSection) => (s.section ? `${s.river}, ${s.section}` : s.river);

const when = (t: number) => {
  const d = new Date(t);
  const today = new Date().toDateString() === d.toDateString();
  return today
    ? `kl. ${d.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' })}`
    : d.toLocaleString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

/** Discharge at the section's gauge, also where its levels are on stage. */
function discharge(s: RiverSection, now = Date.now()): number | null {
  const r = s.gauge ? gauges.get(s.gauge.id)?.q : undefined;
  return r && now - r.time <= DEAD_READING_MS ? r.value : null;
}

const levelText = (v: number | undefined, s: RiverSection) => (v == null ? '' : readingText(v, s.gauge!.unit));
const ARROW = { up: '↑', down: '↓' } as const;
const TREND_NAME = { up: 'stiger', down: 'synker' } as const;

/** The status badge: the grade, coloured by the water now. */
function badge(s: RiverSection, n: SectionNow, cls = 'sp-badge kk-badge'): string {
  const t = n.status ? `${STATUS_NAME[n.status]} vannføring` : s.gauge ? 'Ingen fersk måling' : 'Ingen måler';
  return `<span class="${cls} lv-${n.status ?? 'none'}" title="${esc(t)}">${esc(s.grade)}</span>`;
}

function nowCell(s: RiverSection, n: SectionNow): string {
  if (!n.reading || !s.gauge) return `<span class="sp-now"><span class="empty">–</span><small>${s.gauge ? 'ingen måling' : 'ingen måler'}</small></span>`;
  const arrow = n.trend ? ` <span class="kk-trend" title="${TREND_NAME[n.trend]}">${ARROW[n.trend]}</span>` : '';
  return `<span class="sp-now"><span><b>${readingText(n.reading.value, s.gauge.unit)}</b> ${UNIT_TEXT[s.gauge.unit]}${arrow}</span><small>${n.status ? esc(STATUS_NAME[n.status]) : 'ingen nivåer'}${n.old ? ' · gammel' : ''}</small></span>`;
}

function line(s: RiverSection, dist: number | null): string {
  const bits = [`Grad ${s.grade}`];
  if (s.km) bits.push(`${String(s.km).replace('.', ',')} km`);
  bits.push(s.area);
  if (dist != null) bits.push(`${km(dist)} unna`);
  return bits.map(esc).join(' · ');
}

/**
 * The guide's levels as a bar: grey too little, light blue low, green good,
 * orange high, red too much, with a tick at the reading now.
 */
function levelBar(s: RiverSection, levels: Levels, value: number | null): string {
  const unit = s.gauge!.unit;
  const bounds = [levels.min, levels.low, levels.high, levels.max].filter((x): x is number => x != null);
  if (!bounds.length) return '';
  const first = bounds[0], last = bounds[bounds.length - 1];
  // Stage is metres above sea level (350,9 m): pad by the spread of the levels, not by a share of them.
  const span = Math.max(last - first, unit === 'h' ? 0.2 : Math.max(last * 0.25, 1));
  let lo = Math.max(0, first - span * 0.35), hi = last + span * 0.35;
  if (value != null) (lo = Math.min(lo, value - span * 0.04)), (hi = Math.max(hi, value + span * 0.04));
  const pct = (v: number) => ((v - lo) / (hi - lo)) * 100;
  const zones: [LevelStatus, number, number][] = [];
  const { min, low, high, max } = levels;
  const lowStart = min ?? lo, goodStart = low ?? min ?? lo, goodEnd = high ?? max ?? hi, highEnd = max ?? hi;
  if (min != null) zones.push(['under', lo, min]);
  if (low != null) zones.push(['low', lowStart, low]);
  zones.push(['good', goodStart, goodEnd]);
  if (high != null) zones.push(['high', high, highEnd]);
  if (max != null) zones.push(['over', max, hi]);
  const segs = zones
    .filter(([, a, b]) => b > a)
    .map(([st, a, b]) => `<span class="lv-${st}" style="left:${pct(a).toFixed(1)}%;width:${(pct(b) - pct(a)).toFixed(1)}%" title="${esc(STATUS_NAME[st])}"></span>`)
    .join('');
  const ticks = [...new Set(bounds)].map((b) => `<i style="left:${pct(b).toFixed(1)}%">${readingText(b, unit)}</i>`).join('');
  const now = value != null ? `<b class="kk-now" style="left:${Math.min(100, Math.max(0, pct(value))).toFixed(1)}%" title="Nå: ${readingText(value, unit)} ${UNIT_TEXT[unit]}"></b>` : '';
  return `<div class="kk-bar" role="img" aria-label="${esc(levelsText(levels, s))}">${segs}${now}</div><div class="kk-ticks">${ticks}</div>`;
}

function levelsText(l: Levels, s: RiverSection): string {
  const u = UNIT_TEXT[s.gauge!.unit];
  const bits: string[] = [];
  if (l.min != null) bits.push(`minst ${levelText(l.min, s)}`);
  if (l.low != null || l.high != null) bits.push(`best ${levelText(l.low, s) || '…'}–${levelText(l.high, s) || '…'}`);
  if (l.max != null) bits.push(`høyst ${levelText(l.max, s)}`);
  return `${bits.join(', ')} ${u}`;
}

const ownText = (l: Levels) => {
  const f = (v?: number) => (v == null ? '' : readingText(v, 'q'));
  const bits: string[] = [];
  if (l.min != null) bits.push(`minst ${f(l.min)}`);
  if (l.low != null || l.high != null) bits.push(`best ${f(l.low) || '…'}–${f(l.high) || '…'}`);
  if (l.max != null) bits.push(`høyst ${f(l.max)}`);
  return `${bits.join(', ')} m³/s`;
};

function detail(s: RiverSection, n: SectionNow): string {
  const g = s.gauge;
  const name = g ? GAUGES[g.id] ?? g.id : '';
  const r = n.reading;
  const readingDd = !g ? '' : r
    ? `${readingText(r.value, g.unit)} ${UNIT_TEXT[g.unit]} ${esc(when(r.time))}${n.trend ? `, ${TREND_NAME[n.trend]}` : ''}${n.old ? ' <span class="empty">(gammel måling)</span>' : ''}`
    : `<span class="empty">${loaded ? 'ingen fersk måling' : 'henter…'}</span>`;
  return `
    ${g?.levels ? levelBar(s, g.levels, r?.value ?? null) : ''}
    <dl class="facts sp-facts">
      <dt>Grad</dt><dd>${esc(s.grade)}${s.km ? `, ${String(s.km).replace('.', ',')} km` : ''}</dd>
      <dt>Innsett</dt><dd>${esc(s.put[0])}</dd>
      <dt>Utsett</dt><dd>${esc(s.take[0])}</dd>
      ${g ? `<dt>Måler</dt><dd><a href="${esc(sildreUrl(g.id))}" target="_blank" rel="noopener">${esc(name)}</a> <small class="empty">${esc(g.id)}${g.unit === 'h' ? ', vannstand' : ''}</small></dd>` : '<dt>Måler</dt><dd><span class="empty">ingen</span></dd>'}
      ${g ? `<dt>Nå</dt><dd>${readingDd}</dd>` : ''}
      ${g?.unit === 'h' && discharge(s) != null ? `<dt>Vannføring</dt><dd>${readingText(discharge(s)!, 'q')} m³/s <small class="empty">(nivåene gjelder vannstanden)</small></dd>` : ''}
      ${g?.levels ? `<dt>Nivåer</dt><dd>${esc(levelsText(g.levels, s))}</dd>` : ''}
      ${s.own ? `<dt>I elva</dt><dd>${esc(ownText(s.own))}</dd>` : ''}
    </dl>
    ${g?.indirect ? `<p class="ice-note"><small>Måleren står i en annen elv eller et stykke unna: den sier om det er vann i området, ikke nøyaktig hvor mye det er her.</small></p>` : ''}
    ${s.note ? `<p class="ice-note">${esc(s.note)}</p>` : ''}
    ${s.approx ? `<p class="ice-note"><small>Innsett eller utsett er plassert omtrentlig etter kartet i guiden.</small></p>` : ''}
    <div class="sp-actions">
      <button type="button" class="btn" data-act="map">Vis i kartet</button>
      <button type="button" class="btn" data-act="wx">Vær her</button>
      ${g ? `<a class="btn" href="${esc(sildreUrl(g.id))}" target="_blank" rel="noopener">Sildre ↗</a>` : ''}
    </div>`;
}

function rowHtml(s: RiverSection, n: SectionNow, dist: number | null): string {
  const open = s.id === openId;
  return `<article class="sp${open ? ' open' : ''}" data-id="${esc(s.id)}">
    <button type="button" class="sp-h" aria-expanded="${open}" aria-controls="kk-d-${esc(s.id)}">
      ${badge(s, n)}
      <span class="sp-name"><b>${esc(title(s))}</b><small>${line(s, dist)}</small></span>
      ${nowCell(s, n)}
    </button>
    <div class="sp-d" id="kk-d-${esc(s.id)}"${open ? '' : ' hidden'}>${open ? detail(s, n) : ''}</div>
  </article>`;
}

const ABOUT = `<details class="ws"><summary>Om dataene og elvevett</summary><div>
  <p class="desc">Strekningene, gradene og nivåene er hentet fra Geir Dæhlis padleguide «Eastern Norway» (2025). Vannføringen er siste måling fra NVEs målestasjoner (det Sildre viser), de fleste oppdateres hver time. Fargen sier hvordan målingen står mot nivåene i guiden: <span class="kk-key lv-under"></span> for lite, <span class="kk-key lv-low"></span> lavt, <span class="kk-key lv-good"></span> bra, <span class="kk-key lv-high"></span> høyt, <span class="kk-key lv-over"></span> for mye, hvit uten måling. En stiplet ring betyr at måleren står i en annen elv. Vannstand (m) brukes der guiden sier at vannføringen fra NVE ikke stemmer, som i Sjoa.</p>
  <p class="desc">Om vinteren regner NVE vannføringen ut fra vannstanden, og is i elva kan gjøre tallet helt feil. Mange elver er dessuten islagt.</p>
  <p class="desc">Nivåene er veiledende, og elvene endrer seg med flom, trær og ras. Se på strekningen før du padler, speid uoversiktlige stryk, padl aldri alene, og ha med redningsutstyr og folk som kan bruke det. Kjøp guiden for beskrivelser av stryk, bærer og utfordringer.</p>
</div></details>`;

/* ---------- rendering ---------- */

const SORT_LABEL: Record<Sort, string> = { best: 'Beste vann først', area: 'Område', near: 'Nærmest deg', name: 'Navn' };
const FILTER_LABEL: Record<Filter, string> = { all: 'Alle', good: 'Bra nå', view: 'I kartutsnittet' };

export function renderKayak(): void {
  const el = document.getElementById('kayak');
  if (!el || state.sport !== 'kayak') return;
  const nowMs = Date.now();
  const all = RIVERS.map((s) => ({ s, n: sectionNow(s, gauges, nowMs) }));
  if (sort === 'near') nearby.locate();
  nearby.drawn();
  const distOf = (s: RiverSection) => nearby.distanceTo(putOf(s));
  const view = map.getBounds().pad(0.05);
  const good = all.filter((x) => x.n.status === 'good');
  const inView = all.filter((x) => view.contains([x.s.put[1], x.s.put[2]]) || view.contains([x.s.take[1], x.s.take[2]]));
  const list = filter === 'good' ? good : filter === 'view' ? inView : all;

  const rank = (x: { n: SectionNow }) => (x.n.status ? STATUS_RANK[x.n.status] : 9);
  const byName = (a: { s: RiverSection }, b: { s: RiverSection }) => title(a.s).localeCompare(title(b.s), 'nb');
  const nearYou = sort === 'near' && nearby.here !== null;
  if (nearYou) list.sort((a, b) => distOf(a.s)! - distOf(b.s)!);
  else if (sort === 'name') list.sort(byName);
  else if (sort === 'area') list.sort((a, b) => AREAS.indexOf(a.s.area) - AREAS.indexOf(b.s.area) || byName(a, b));
  else list.sort((a, b) => rank(a) - rank(b) || byName(a, b));

  let rows = '';
  let area = '';
  for (const x of list) {
    if (sort === 'area' && x.s.area !== area) {
      area = x.s.area;
      rows += `<h3 class="kk-area">${esc(area)}</h3>`;
    }
    rows += rowHtml(x.s, x.n, distOf(x.s));
  }

  const measured = all.filter((x) => x.n.reading).length;
  let scope = !loaded ? status
    : !list.length ? (filter === 'good' ? 'Ingen strekninger har bra vannføring akkurat nå.' : 'Ingen strekninger i kartutsnittet. Flytt eller zoom ut kartet.')
    : `${good.length} av ${RIVERS.length} strekninger har bra vannføring nå. ${measured} har fersk måling.`;
  if (loaded && status) scope = `${status} ${scope}`;
  const nearNote = sort === 'near' ? nearby.note() : '';

  el.innerHTML = `
    <div class="surf-top">
      <p class="kicker">Elvepadling · Østlandet</p>
      <label class="ctrl"><span>Sorter</span><select id="kayak-sort">
        ${(['best', 'area', 'near', 'name'] as const).map((s) => `<option value="${s}"${sort === s ? ' selected' : ''}>${SORT_LABEL[s]}</option>`).join('')}
      </select></label>
    </div>
    <div class="cg-filter" role="radiogroup" aria-label="Hvilke strekninger">
      ${(['all', 'good', 'view'] as const).map((f) => `<button type="button" role="radio" data-filter="${f}" aria-checked="${filter === f}">${FILTER_LABEL[f]} <small>${f === 'all' ? all.length : f === 'good' ? good.length : inView.length}</small></button>`).join('')}
    </div>
    <p class="desc surf-status">${esc(scope)}</p>
    ${nearNote ? `<p class="desc surf-status">${esc(nearNote)}</p>` : ''}
    <div class="splist">${rows}</div>
    ${ABOUT}
    <p class="wx-src">Vannføring: <a href="https://sildre.nve.no/" target="_blank" rel="noopener">NVE / Sildre</a>. Strekninger og nivåer: Geir Dæhli, «Eastern Norway» (2025).</p>`;

  const items: KayakItem[] = all.map(({ s, n }) => ({
    section: s,
    status: n.status,
    q: discharge(s, nowMs),
    indirect: !!s.gauge?.indirect,
    old: n.old,
  }));
  drawKayakMarkers(items, openId, popupFor);
}

/* ---------- map popup ---------- */

function popupFor(item: KayakItem): HTMLElement {
  count('kayak-marker');
  const s = item.section;
  const n = sectionNow(s, gauges);
  const g = s.gauge;
  const el = document.createElement('div');
  el.className = 'sp-pop';
  el.innerHTML = `
    <div class="sp-pop-h">${badge(s, n)}<span class="sp-name"><b>${esc(title(s))}</b><small>${line(s, null)}</small></span></div>
    <dl class="facts sp-facts">
      ${g ? `<dt>Nå</dt><dd>${n.reading ? `${readingText(n.reading.value, g.unit)} ${UNIT_TEXT[g.unit]}${n.trend ? ` ${ARROW[n.trend]}` : ''}${n.status ? ` · ${esc(STATUS_NAME[n.status])}` : ''}` : '<span class="empty">ingen fersk måling</span>'}</dd>` : ''}
      ${g?.levels ? `<dt>Nivåer</dt><dd>${esc(levelsText(g.levels, s))}</dd>` : ''}
      ${g ? `<dt>Måler</dt><dd>${esc(GAUGES[g.id] ?? g.id)}${g.indirect ? ' <small class="empty">(annen elv)</small>' : ''}</dd>` : ''}
      <dt>Strekning</dt><dd>${esc(s.put[0])} → ${esc(s.take[0])}</dd>
    </dl>
    <div class="sp-actions"><button type="button" class="btn primary" data-act="more">Mer</button>
      ${g ? `<a class="btn" href="${esc(sildreUrl(g.id))}" target="_blank" rel="noopener">Sildre ↗</a>` : ''}</div>`;
  el.querySelector('[data-act="more"]')!.addEventListener('click', () => {
    closeKayakPopup();
    hooks?.onDetails(s.id);
  });
  return el;
}

/* ---------- data + events ---------- */

/** The latest readings; `note` is "Uten nett · lagret …" for a stored copy. */
export function setGauges(data: Map<string, GaugeNow>, note: string): void {
  gauges = data;
  loaded = true;
  status = note.replace(/ · $/, '.');
  renderKayak();
}

export function setKayakStatus(text: string): void {
  status = text;
  renderKayak();
}

/** Open (expand) a section in the list and scroll it into view. */
export function openSection(id: string): void {
  openId = id;
  // Make sure the list shows it.
  const s = find(id);
  if (filter === 'view' || (filter === 'good' && s && sectionNow(s, gauges).status !== 'good')) filter = 'all';
  renderKayak();
  document.querySelector(`#kayak .sp[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

const find = (id: string | undefined) => (id ? RIVERS.find((s) => s.id === id) : undefined);

export function initKayak(h: KayakHooks): void {
  hooks = h;
  const el = $('kayak');
  el.addEventListener('change', (e) => {
    const t = e.target as HTMLElement;
    if (t.id !== 'kayak-sort') return;
    const v = (t as HTMLSelectElement).value;
    sort = v === 'area' || v === 'near' || v === 'name' ? v : 'best';
    if (sort === 'near') {
      count('kayak-sort-near');
      nearby.retry();
    }
    if (sort === 'area') count('kayak-sort-area');
    renderKayak();
  });
  el.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const f = t.closest<HTMLElement>('[data-filter]')?.dataset.filter;
    if (f === 'all' || f === 'good' || f === 'view') {
      filter = f;
      return renderKayak();
    }
    const id = t.closest<HTMLElement>('.sp')?.dataset.id;
    const s = find(id);
    if (!id || !s) return;
    const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'map') {
      const [a, b] = [s.put, s.take];
      return hooks?.onShowOnMap(putOf(s), [[Math.min(a[1], b[1]), Math.min(a[2], b[2])], [Math.max(a[1], b[1]), Math.max(a[2], b[2])]]);
    }
    if (act === 'wx') return hooks?.onWeather(putOf(s));
    if (t.closest('.sp-h')) {
      openId = openId === id ? null : id;
      if (openId) count('kayak-list');
      renderKayak();
      if (openId) document.querySelector(`#kayak .sp[data-id="${CSS.escape(openId)}"]`)?.scrollIntoView({ block: 'nearest' });
    }
  });
  renderKayak();
}
