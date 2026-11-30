/**
 * ATES v.2 (Avalanche Terrain Exposure Scale; Statham & Campbell, NHESS 2025),
 * in Norway KAST v2.0 (Varsom's translation). Five classes for how exposed a
 * route is to avalanche terrain, from 0 (none) to 4 (extreme). The class says
 * nothing about the day's conditions: it is set once for a route, and the
 * day's danger level decides what class is reasonable.
 *
 * In tourit the class is the user's own (or the source's) classification of a
 * saved route; the app doesn't work it out.
 */

export type Ates = 0 | 1 | 2 | 3 | 4;

export const ATES_CLASSES: readonly Ates[] = [0, 1, 2, 3, 4];

/**
 * Names from KAST v2.0. Colours 1–3 are the ski-run colours ATES maps use
 * (green, blue, black); grey for 0 and red for 4 are our own choice.
 */
export const ATES: Record<Ates, { name: string; color: string; ink: string; text: string }> = {
  0: { name: 'Ikke skredterreng', color: '#cfd6dd', ink: '#16202b', text: 'Ingen kjent eksponering for snøskred: svært slakt terreng, eller tett skog godt unna kjente skredbaner.' },
  1: { name: 'Enkelt', color: '#2e8b3e', ink: '#fff', text: 'Slakt og åpent terreng eller bratt, tett skog. Kan krysse utløpet av sjeldne skred. Mange veivalg som reduserer eller fjerner eksponeringen.' },
  2: { name: 'Utfordrende', color: '#1f63c4', ink: '#fff', text: 'Eksponering for tydelige skredbaner, løsneområder, terrengfeller eller fare ovenfra. Med nøyaktige veivalg kan eksponeringen ofte reduseres eller unngås.' },
  3: { name: 'Komplekst', color: '#16202b', ink: '#fff', text: 'Flere overlappende skredbaner eller store, bratte og åpne flater, ofte under løsneområder. Små muligheter til å redusere eksponeringen.' },
  4: { name: 'Ekstremt', color: '#b71c1c', ink: '#fff', text: 'Svært bratte sider med klipper, rygger, renner eller bresprekker, eller hele tiden under fare ovenfra. Ingen måte å redusere eksponeringen på; selv små skred kan være dødelige.' },
};

export const atesLabel = (a: Ates) => `ATES ${a} ${ATES[a].name}`;

/** A class from stored or typed-in data (number or numeric string), or undefined. */
export function parseAtes(v: unknown): Ates | undefined {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 4 ? (n as Ates) : undefined;
}

export const VARIANT_MAX = 60;
export const NOTE_MAX = 1000;

/** Trimmed text, cut at `max` characters; undefined when empty or not a string. */
export function cleanText(v: unknown, max: number): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim().slice(0, max).trim();
  return t || undefined;
}

/** What a route says about itself beyond its line: terrain class, variant ("Via Nelmarvarden") and a free note. */
export interface RouteMeta {
  ates?: Ates;
  variant?: string;
  note?: string;
}

/** The route meta in `v`, cleaned; fields that are missing or invalid are left out (not set to undefined). */
export function routeMeta(v: unknown): RouteMeta {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const m: RouteMeta = {};
  const ates = parseAtes(o.ates);
  const variant = cleanText(o.variant, VARIANT_MAX);
  const note = cleanText(o.note, NOTE_MAX);
  if (ates !== undefined) m.ates = ates;
  if (variant) m.variant = variant;
  if (note) m.note = note;
  return m;
}
