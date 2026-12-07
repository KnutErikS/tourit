/**
 * Whitewater sections in eastern Norway for the Kajakk tab.
 *
 * Facts per section (where it starts and ends, grade, length, the gauge and the
 * water levels it is good at) are taken from Geir Dæhli's guide «Eastern Norway»
 * (2025 edition). Notes are our own short summaries. Positions are where the put-in
 * and take-out names are in Kartverket's place-name register, checked against the
 * guide's maps and section lengths: good enough to find the river, not to find the
 * eddy. A few are placed along the river from the guide's map and say so.
 *
 * Gauges are NVE's (sildre.nve.no) by station number. `unit` says what the levels
 * are read on: 'q' discharge in m³/s, 'h' stage in m on the gauge's own datum
 * (used where the guide gives stage and warns that the discharge is off, as on
 * Sjoa, or where it only gives stage). `indirect` marks a gauge in another river
 * or far from the section: it tells you whether the area has water, not exactly
 * how much this section has. `own` is the flow wanted in the river itself, for
 * when you stand on the bridge.
 *
 * Levels: below `min` too little, `min`–`low` low but runnable, `low`–`high`
 * the guide's optimum, `high`–`max` high, above `max` too much. Any may be
 * missing; see domain/riverLevel.ts.
 *
 * Adding a section: id is a lowercase slug; grade as the guide has it (I–VI,
 * X = portage).
 */

export type Area =
  | 'Telemark'
  | 'Kongsberg og Drammen'
  | 'Oslo og Akershus'
  | 'Numedal og Sigdal'
  | 'Hallingdal'
  | 'Valdres og Land'
  | 'Gudbrandsdalen'
  | 'Ottadalen'
  | 'Østerdalen'
  | 'Femund og Trysil';

/** North to south, roughly as you would travel the list. */
export const AREAS: Area[] = [
  'Ottadalen', 'Gudbrandsdalen', 'Østerdalen', 'Femund og Trysil', 'Valdres og Land',
  'Hallingdal', 'Numedal og Sigdal', 'Telemark', 'Kongsberg og Drammen', 'Oslo og Akershus',
];

export interface Levels {
  min?: number;
  low?: number;
  high?: number;
  max?: number;
}

export type GaugeUnit = 'q' | 'h';

export interface SectionGauge {
  /** NVE station number, e.g. '2.32.0'. */
  id: string;
  unit: GaugeUnit;
  indirect?: boolean;
  levels?: Levels;
}

/** [name, lat, lng] */
export type Place = [string, number, number];

export interface RiverSection {
  id: string;
  river: string;
  section?: string;
  area: Area;
  grade: string;
  km?: number;
  put: Place;
  take: Place;
  gauge?: SectionGauge;
  own?: Levels;
  note?: string;
  /** Put-in or take-out placed along the river from the guide's map, not found by name. */
  approx?: boolean;
}

/** NVE gauges the sections use: station number → the name shown. */
export const GAUGES: Record<string, string> = {
  '2.479.0': 'Li bru',
  '2.32.0': 'Atnasjø',
  '12.209.0': 'Urula',
  '16.128.0': 'Austbygdåi',
  '12.193.0': 'Fiskum',
  '15.21.0': 'Jondalselv',
  '2.1151.0': 'Frya bru',
  '2.290.0': 'Brustuen',
  '2.268.0': 'Akslen',
  '12.8.0': 'Grønvold bru',
  '12.178.0': 'Eggedal',
  '12.70.0': 'Etna',
  '2.284.0': 'Sælatunga',
  '2.129.0': 'Dølplass',
  '311.4.0': 'Femundsenden',
  '2.303.0': 'Dombås',
  '2.614.0': 'Rosten',
  '2.461.0': 'Fossen',
  '2.578.0': 'Søndre Imssjøen',
  '7.29.0': 'Lysaker mølle',
  '2.267.0': 'Mistra bru',
  '12.215.0': 'Storeskar',
  '15.79.0': 'Ossjøen',
  '2.275.0': 'Liavatn',
  '2.291.0': 'Tora',
  '2.25.0': 'Lalm',
  '311.460.0': 'Engeren',
  '2.595.0': 'Faukstad',
  '16.155.0': 'Sønnlandsvatn',
  '2.265.0': 'Unsetåa',
  '2.439.0': 'Kvarstadseter',
  '12.171.0': 'Hølervatn',
};

export const RIVERS: RiverSection[] = [
  // ---------- Ottadalen ----------
  { id: 'finna', river: 'Finna', area: 'Ottadalen', grade: 'IV', km: 8.7,
    put: ['Skjerva bru', 61.9227, 8.987], take: ['Vågåmo', 61.875, 9.0967],
    gauge: { id: '2.284.0', unit: 'q', levels: { min: 9, low: 14, high: 22, max: 32 } },
    note: 'Dyp V-dal med bratte, korte stryk. Over ca. 37 m³/s nærmer det seg V. Vanskelig å komme seg ut av juvet.' },
  { id: 'skjerva', river: 'Skjerva', area: 'Ottadalen', grade: 'IV–VI', km: 14.5,
    put: ['Grønhøkollan', 62.0068, 8.9339], take: ['Skjerva bru (Finna)', 61.9227, 8.987],
    gauge: { id: '2.284.0', unit: 'q', indirect: true, levels: { low: 15, high: 20 } }, own: { low: 6, high: 8 },
    note: 'Bratt og teknisk på fjell hele veien, flere fall og blokkeringer som må bæres. Sælatunga i Finna stemmer ikke alltid med Skjerva.' },
  { id: 'bovra-ovre', river: 'Bøvra', section: 'øvre', area: 'Ottadalen', grade: 'IV−', km: 7.8,
    put: ['Dalsvatnet', 61.6928, 8.1781], take: ['Brustuen (Rustadjuvet)', 61.7262, 8.296],
    gauge: { id: '2.290.0', unit: 'q', levels: { low: 9, high: 25 } },
    note: 'Bresmeltet. Tekniske stryk, smale trange partier og små drops. Ser lettere ut enn det er når vannet er oppe.' },
  { id: 'bovra-juv', river: 'Bøvra', section: 'Rustadjuvet og Galdesandjuvet', area: 'Ottadalen', grade: 'V', km: 3.1,
    put: ['Rustadjuvet', 61.7203, 8.307], take: ['Galdesand', 61.7217, 8.353],
    gauge: { id: '2.290.0', unit: 'q', levels: { low: 6.3, high: 12 } },
    note: 'To juv som bare går på svært lav vannføring, oftest kalde, tørre høstdager. Speid nøye; nesten umulig å komme seg ut.' },
  { id: 'bovra-nedre', river: 'Bøvra', section: 'nedre', area: 'Ottadalen', grade: 'IV−', km: 9.1,
    put: ['Flåklypa', 61.7944, 8.4457], take: ['Lom', 61.8377, 8.5684],
    gauge: { id: '2.268.0', unit: 'q', levels: { low: 25, high: 60 } },
    note: 'Stor og kraftig, blir svært kraftig på mye vann. Måleren påvirkes av masser som flytter seg fra år til år.' },
  { id: 'ostri', river: 'Ostri', area: 'Ottadalen', grade: 'IV / II–III', km: 4.4,
    put: ['Liavatnet', 61.8541, 7.7629], take: ['Dyringen', 61.8876, 7.8007],
    gauge: { id: '2.275.0', unit: 'q', levels: { low: 13, high: 25 } },
    note: 'Kort, kraftig og sammenhengende ned til brua, lettere under. Enkel å kjøre flere ganger samme dag.' },
  { id: 'tora', river: 'Tora', area: 'Ottadalen', grade: 'IV+', km: 0.6,
    put: ['Føysa', 62.0139, 7.8663], take: ['Tora (rv. 15)', 62.0077, 7.867],
    gauge: { id: '2.291.0', unit: 'q', levels: { min: 6, low: 8, high: 10, max: 12 } },
    note: 'Bare 700 m med drops og sklier, lett å speide alt. Delvis bresmeltet: sesong fra juli til oktober, best fra midten av juli. Blir fort kraftig over optimum.' },
  { id: 'otta-stuttgongen', river: 'Otta', section: 'Stuttgongen', area: 'Ottadalen', grade: 'IV', km: 3.6,
    put: ['Heimdalsvatnet', 61.9975, 7.7041], take: ['Stuttgongen', 62.0126, 7.7599],
    gauge: { id: '2.291.0', unit: 'q', indirect: true, levels: { low: 15, high: 20 } }, own: { low: 10, high: 15 },
    note: 'Mange små drops. Best fra midten av juli; før det trengs kaldt, tørt vær.' },
  { id: 'otta-pollfoss', river: 'Otta', section: 'Pollfoss', area: 'Ottadalen', grade: 'III–IV', km: 7.4,
    put: ['Vuluvatnet', 62.0, 7.81], take: ['Pollfoss', 61.9599, 7.8973],
    own: { low: 25, high: 40 },
    note: 'Tåler mye mer vann enn Stuttgongen. Ingen måler i guiden: se på elva.' },
  { id: 'otta-familie', river: 'Otta', section: 'familieløpet', area: 'Ottadalen', grade: 'II', km: 13,
    put: ['Fossen', 61.8051, 9.3052], take: ['Otta', 61.7712, 9.5352],
    gauge: { id: '2.25.0', unit: 'q' },
    note: 'Lang, rolig storelv med ett stryk under brua ved Åsåren. Guiden sier de gamle nivåene for Lalm ikke lenger gjelder.' },
  { id: 'tundra', river: 'Tundra', area: 'Ottadalen', grade: 'IV', km: 5,
    put: ['Tundradalsætre', 61.8536, 7.9953], take: ['Brumillomsætrin', 61.8887, 8.0194],
    own: { low: 7, high: 11 },
    note: 'Bratt og blokkert i juv, gjennomsnittlig 5 % fall. Flommen i 2018 endret elveleiet; et utløp kan ikke lenger bæres på venstre side ved mye vann. Absolutt ukjørbart fall ved utsettet.' },
  { id: 'skjoli', river: 'Skjøli', area: 'Ottadalen', grade: 'IV+ / III', km: 8.5,
    put: ['Lundadalssætri', 61.835, 8.24], take: ['Otta (Skjåk)', 61.8755, 8.2846],
    own: { low: 11, high: 20, max: 23 },
    note: 'Bratt og blokkert med steiner; lange IV–V-stryk. Manuell måler ved elva. Flommen i 2018 kan ha endret både elva og måleren. Vannet kan stige mye i løpet av en varm dag.', approx: true },

  // ---------- Gudbrandsdalen ----------
  { id: 'sjoa-steinholet', river: 'Sjoa', section: 'Steinholet', area: 'Gudbrandsdalen', grade: 'II', km: 4.9,
    put: ['Steinholet', 61.635, 9.005], take: ['Øvre Tråsåfossen', 61.6683, 9.0359],
    gauge: { id: '2.595.0', unit: 'h', levels: { low: 350.79, high: 351.01 } },
    note: 'Ta ut før Øvre Tråsåfoss. Nivåene er nye fra 2025: elveleiet ved Faukstad har endret seg, så vannføringen NVE regner ut stemmer dårlig.' },
  { id: 'sjoa-ridderspranget', river: 'Sjoa', section: 'Ridderspranget', area: 'Gudbrandsdalen', grade: 'IV', km: 7.5,
    put: ['Ridderspranget', 61.6808, 9.0747], take: ['Leirflaten', 61.7332, 9.171],
    gauge: { id: '2.595.0', unit: 'h', levels: { low: 350.79, high: 350.97 } },
    note: 'Store stoppere og fall som vanligvis ikke kjøres. Nivå lest på vannstanden ved Faukstad (nye tall fra 2025).' },
  { id: 'sjoa-aseng', river: 'Sjoa', section: 'Åsengjuvet', area: 'Gudbrandsdalen', grade: 'III–IV', km: 13.1,
    put: ['Leirflaten', 61.7332, 9.171], take: ['Prestgard bru', 61.7514, 9.3021],
    gauge: { id: '2.595.0', unit: 'h', levels: { low: 350.94, high: 351.11 } },
    note: 'Store blokker og stoppere i juvet. Nivå lest på vannstanden ved Faukstad (nye tall fra 2025).' },
  { id: 'sjoa-normal', river: 'Sjoa', section: 'normalløpet', area: 'Gudbrandsdalen', grade: 'II+–III', km: 10.6,
    put: ['Prestgard bru', 61.7514, 9.3021], take: ['Faukstad', 61.7096, 9.4252],
    gauge: { id: '2.595.0', unit: 'h', levels: { low: 350.79, high: 351.24 } },
    note: 'Norges mest padlede elv: lange, sammenhengende stryk tett ved veien.' },
  { id: 'sjoa-amot', river: 'Sjoa', section: 'Åmot', area: 'Gudbrandsdalen', grade: 'II–IV+', km: 6.6,
    put: ['Faukstad', 61.7096, 9.4252], take: ['Åmot', 61.6801, 9.5344],
    gauge: { id: '2.595.0', unit: 'h', levels: { low: 350.79, high: 351.01 } },
    note: 'Stoppere og en motvegg; det kraftigste kommer helt til slutt ved Åmot.' },
  { id: 'rosten', river: 'Gudbrandsdalslågen', section: 'Rosten', area: 'Gudbrandsdalen', grade: 'IV / III−', km: 5.6,
    put: ['Rost', 61.8675, 9.4105], take: ['Sel', 61.8411, 9.4089],
    gauge: { id: '2.614.0', unit: 'q', levels: { min: 10, low: 13, high: 20 } },
    note: 'Ødelagt av utbygging i 2019: det går bare vann her ved flom. Blokkerte stryk og drops i juv.' },
  { id: 'jori-ovre', river: 'Jori', section: 'øvre', area: 'Gudbrandsdalen', grade: 'V', km: 3.5,
    put: ['nedenfor Skamsdalsætrin', 62.225, 8.96], take: ['Nysætri', 62.1977, 8.9257],
    gauge: { id: '2.303.0', unit: 'q', indirect: true, levels: { low: 15, high: 22 } }, own: { low: 6, high: 11 },
    note: 'Lange sklier og drops i åpent terreng. Måleren på Dombås er langt nedenfor.', approx: true },
  { id: 'jori-nedre', river: 'Jori', section: 'nedre', area: 'Gudbrandsdalen', grade: 'IV−', km: 9.7,
    put: ['Reindøl', 62.1421, 9.0066], take: ['Dombås', 62.0755, 9.1279],
    gauge: { id: '2.303.0', unit: 'q', levels: { min: 14, low: 16, high: 34 } },
    note: 'Lange, sammenhengende og litt blokkerte stryk i lav V-dal, mest III–IV. Langt til vei nederst. Fortsatt morsomt opp mot 38 m³/s; over 69 blir det svært alvorlig.' },
  { id: 'grona', river: 'Grøna', area: 'Gudbrandsdalen', grade: 'V', km: 3,
    put: ['under storfallet', 62.125, 9.07], take: ['Grønbøgen (Jori)', 62.115, 9.0904],
    gauge: { id: '2.303.0', unit: 'q', indirect: true, levels: { low: 9, high: 12 } }, own: { low: 5, high: 6 },
    note: 'Svært blokkert i dypt juv. Noen få cm mer vann gjør stor forskjell; juvet er forpliktende. Bær opp til innsettet.', approx: true },
  { id: 'lora-ovre', river: 'Lora', section: 'øvre', area: 'Gudbrandsdalen', grade: 'III', km: 9.8,
    put: ['Nysætri (Lordalen)', 62.0547, 8.3569], take: ['Ruste', 62.0894, 8.5229],
    gauge: { id: '2.303.0', unit: 'q', indirect: true }, own: { low: 15, high: 25 },
    note: 'Lange, sammenhengende stryk; best på middels til mye vann. Følger stort sett Jori (måler Dombås). Få og små bakevjer.' },
  { id: 'lora-juv', river: 'Lora', section: 'juvet', area: 'Gudbrandsdalen', grade: 'IV / III', km: 10.7,
    put: ['Ruste', 62.0894, 8.5229], take: ['Lorbrue', 62.1299, 8.6963],
    gauge: { id: '2.303.0', unit: 'q', indirect: true }, own: { low: 8, high: 15 },
    note: 'Sklien under Ruste bru fører rett inn i juvet; ved mye vann blir bakevjene før den svært små. Stopp i god tid før fallet ved Haukruste.' },
  { id: 'store-ula', river: 'Store Ula', area: 'Gudbrandsdalen', grade: 'II–IV', km: 4.4,
    put: ['Spranget', 61.8392, 9.724], take: ['Mysusæter', 61.8102, 9.6875],
    own: { low: 6, high: 8 },
    note: 'Lange sklier og fossene i Store Ula. Bør være lite vann. Manuell måler ved dammen: 30 cm er godt. Flere har fått varige ryggskader i Ula-fallene.' },
  { id: 'ula', river: 'Ula', area: 'Gudbrandsdalen', grade: 'IV / III', km: 5.2,
    put: ['Mysusæter', 61.8102, 9.6875], take: ['Ula bru (Sel)', 61.7999, 9.5548],
    own: { min: 5, low: 8, high: 12 },
    note: 'Bratt, lange og blokkerte stryk i V-dal. Manuell måler ved dammen bør vise minst 33 cm.' },
  { id: 'frya', river: 'Frya', area: 'Gudbrandsdalen', grade: 'II–IV', km: 22,
    put: ['Dalseggsætra', 61.726, 9.9394], take: ['Frya (E6)', 61.548, 10.0405],
    gauge: { id: '2.1151.0', unit: 'q', levels: { min: 6, low: 7, high: 10, max: 12 } },
    note: 'Lang klassiker: grusstryk som blir gradvis brattere, med høydepunktet de siste 4,5 km. Måleren er høyt oppe, så nede er det mer vann. Hold til venstre ved «Nøkkelhullet».' },
  { id: 'breida', river: 'Breida', area: 'Gudbrandsdalen', grade: 'III / V', km: 6.3,
    put: ['Skotten', 61.4969, 10.3105], take: ['samløpet med Tromsa', 61.466, 10.2244],
    gauge: { id: '2.1151.0', unit: 'q', indirect: true, levels: { max: 6 } }, own: { low: 4, high: 5 },
    note: 'Øvre del på middels til mye vann; juvet nederst er bare kjørt på svært lite vann. Svært tungt å komme seg ut. Se på elva fra brua ved Nere Slåråke.' },
  { id: 'tromsa-ovre', river: 'Tromsa', section: 'øvre', area: 'Gudbrandsdalen', grade: 'III+', km: 9.3,
    put: ['Åmotsætra', 61.4325, 10.4472], take: ['Brekkom', 61.4603, 10.3268],
    gauge: { id: '2.1151.0', unit: 'q', indirect: true },
    note: 'Grusstryk. Trenger mer vann enn nedre del. Bær Storfallet: ta ut på øya 100 m før.' },
  { id: 'tromsa-nedre', river: 'Tromsa', section: 'nedre', area: 'Gudbrandsdalen', grade: 'IV', km: 5.6,
    put: ['Brekkom', 61.4603, 10.3268], take: ['Iskyrkja (Flye)', 61.4621, 10.1999],
    gauge: { id: '2.1151.0', unit: 'q', indirect: true, levels: { low: 9, high: 13, max: 20 } },
    note: 'Lange, blokkerte og tekniske stryk som blir gradvis vanskeligere. Ta ut ved Iskyrkja, ikke fortsett mot Flye. Betongplattformen under E6-brua ved Fåvang: akkurat dekket = bra for nedre.' },
  { id: 'nordaa', river: 'Nordåa', area: 'Gudbrandsdalen', grade: 'III−', km: 7.9,
    put: ['Døramot', 61.6212, 10.1663], take: ['Stulen', 61.559, 10.1662],
    own: { low: 9, high: 15 },
    note: 'Lange grusstryk i V-dal som blir brattere mot slutten. Kan nesten ikke få for mye vann. Ingen måler: god når elvene rundt er høye.' },
  { id: 'soraa', river: 'Søråa', area: 'Gudbrandsdalen', grade: 'V− / IV', km: 7.7,
    put: ['Sørstulen', 61.5872, 10.2174], take: ['Stulen', 61.559, 10.1662],
    own: { low: 4, high: 7 },
    note: 'En av Norges bratteste blokkerte bekker, i dyp V-dal. Skal se nesten for lav ut fra brua. Svært tungt å komme seg ut.' },

  // ---------- Østerdalen ----------
  { id: 'atna-doralen', river: 'Atna', section: 'Dørålen', area: 'Østerdalen', grade: 'II–IV', km: 15,
    put: ['Dørålsæter', 61.9985, 9.805], take: ['Berg', 62.0035, 10.0194],
    gauge: { id: '2.479.0', unit: 'q', levels: { low: 4.2, high: 6.1 } },
    note: 'Smalt juv 20–30 m ned i fjellet. Må være lite vann, ellers forsvinner bakevjene før bæringene. To obligatoriske bæringer. Veien til Dørålsæter er åpen fra juni til 20. september.' },
  { id: 'atna-nedre', river: 'Atna', section: 'nedre', area: 'Østerdalen', grade: 'III', km: 20.2,
    put: ['Atnasjøen', 61.852, 10.222], take: ['Mogrenda', 61.7822, 10.4999],
    gauge: { id: '2.32.0', unit: 'q', levels: { min: 15, low: 20 } },
    note: 'Lett og lang tur med brede grusstryk og noen terskler. Også god på mye vann.' },
  { id: 'setninga', river: 'Setninga', area: 'Østerdalen', grade: 'II–III+', km: 13.4,
    put: ['Sjøli', 61.7589, 10.2639], take: ['Mogrenda', 61.7822, 10.4999],
    gauge: { id: '2.32.0', unit: 'q', indirect: true, levels: { min: 15, low: 20 } }, own: { low: 10, high: 15 },
    note: 'Klart vann og lange stryk mellom III og IV. Stein midt i strømmen under den første brua (dødsulykke 2012). Is-broer kan være et problem i mai.' },
  { id: 'hira', river: 'Hira', area: 'Østerdalen', grade: 'III+', km: 17,
    put: ['Storfjellsætra', 61.6743, 10.5391], take: ['Dammyra', 61.743, 10.7099],
    gauge: { id: '2.578.0', unit: 'q', indirect: true }, own: { low: 6, high: 12 },
    note: 'Lett tur med flate partier og små fall og drops. Ingen måler: god når Imsa, Setninga og Atna har godt vann. To høye fall nederst må bæres.' },
  { id: 'folla', river: 'Folla', area: 'Østerdalen', grade: 'III', km: 10.1,
    put: ['Moan', 62.1939, 10.277], take: ['Dølplass', 62.1914, 10.4544],
    gauge: { id: '2.129.0', unit: 'q', levels: { min: 15, low: 25, high: 50 } },
    note: 'Brede, sammenhengende grusstryk med mye vann tidlig i sesongen. Svær stopper i krappsvingen ved Moskard på mye vann. Fine formasjoner rundt 27 m³/s.' },
  { id: 'solna', river: 'Sølna', area: 'Østerdalen', grade: 'II', km: 8.8,
    put: ['Franksætra', 62.0706, 10.3934], take: ['Tunstad', 62.1053, 10.537],
    note: 'Lett tur med stryk og få bakevjer. Trenger vårflom eller mye regn. Ta ut før juvet ved Tunstad.' },
  { id: 'imsa-ovre', river: 'Imsa', section: 'øvre', area: 'Østerdalen', grade: 'III', km: 4.5,
    put: ['Imsenden', 61.543, 10.6658], take: ['Kvitkalen', 61.5287, 10.7337],
    gauge: { id: '2.578.0', unit: 'q', levels: { min: 6, low: 8, high: 16 } },
    note: 'Klassisk III. Bær Kvitkallen-fallene. Best på mye vann.' },
  { id: 'imsa-nedre', river: 'Imsa', section: 'nedre', area: 'Østerdalen', grade: 'III', km: 8.3,
    put: ['Nybru', 61.4829, 10.8851], take: ['Imsroa', 61.4642, 11.0165],
    gauge: { id: '2.578.0', unit: 'q', levels: { min: 6, low: 8, high: 16 } },
    note: 'Lange, sammenhengende stryk. Etter flommen i 2014 er det en svært farlig stopper over hele elva. Fra brua ved riksveien bør det se ut som over 20 m³/s.' },
  { id: 'hovda-ovre', river: 'Hovda', section: 'øvre', area: 'Østerdalen', grade: 'IV', km: 5.1,
    put: ['Bjørnbergsbua', 61.1912, 11.1475], take: ['Torestronget', 61.2021, 11.2147],
    gauge: { id: '2.578.0', unit: 'q', indirect: true }, own: { low: 6, high: 12 },
    note: 'Blokkerte stryk, drops og et rent 7 m fall. Bare på ganske lite vann: 0,25–0,40 m på måleren ved brua over hovedveien (maks ca. 0,55). Imsa (ca. 9 m³/s) stemmer bedre enn Åsta.' },
  { id: 'hovda-nedre', river: 'Hovda', section: 'nedre', area: 'Østerdalen', grade: 'III−', km: 7.5,
    put: ['Torestronget', 61.2021, 11.2147], take: ['Sætre (rv. 3)', 61.2127, 11.3284],
    gauge: { id: '2.578.0', unit: 'q', indirect: true }, own: { low: 12, high: 25 },
    note: 'Grusstryk og to korte juv som blir kraftige på mye vann. 0,4–0,6 m på måleren ved hovedveien.' },
  { id: 'asta', river: 'Åsta', area: 'Østerdalen', grade: 'III–III+', km: 11.9,
    put: ['Holmbua', 61.1034, 11.155], take: ['Åsta', 61.0743, 11.3484],
    gauge: { id: '2.439.0', unit: 'q', levels: { min: 16, low: 20, high: 32 } },
    note: 'Endeløse steinstryk og få bakevjer. Måleren er langt oppe i elva. Over 32 m³/s blir mange stryk alvorlige (IV).' },
  { id: 'mistra', river: 'Mistra', area: 'Østerdalen', grade: 'II–IV', km: 19.9,
    put: ['Grønholmen', 61.7767, 11.4219], take: ['Åkrestrømmen', 61.6956, 11.2094],
    gauge: { id: '2.267.0', unit: 'q', levels: { min: 9, low: 14, high: 30 } },
    note: 'Lange, brede stryk som blir brattere og mer blokkert mot slutten av juvet. Nedre del blir svært kraftig over optimum; øvre del er best over 30 m³/s.' },
  { id: 'unnsetaa', river: 'Unnsetåa', area: 'Østerdalen', grade: 'II / IV−', km: 8.1,
    put: ['Kverninga', 61.9925, 11.0948], take: ['Elvål', 61.9317, 11.0558],
    gauge: { id: '2.265.0', unit: 'q', levels: { min: 10, low: 14, high: 45 } },
    note: 'Kjedelig start, men juvet etter Fellinga er overraskende bra. Sett ut ved Fellinga når det er lite vann.' },
  { id: 'speka', river: 'Speka', area: 'Østerdalen', grade: 'IV', km: 6.1,
    put: ['Helgesvollen', 62.2103, 11.0973], take: ['Søndre Spekehogget', 62.1989, 11.0136],
    gauge: { id: '2.265.0', unit: 'q', indirect: true, levels: { low: 12, high: 20 } }, own: { low: 8, high: 13 },
    note: 'Øvre del av Unnsetåa. Inngangsfallet i Nordre Spekehogget kan by på problemer selv på lite vann; få og små bakevjer før det.' },

  // ---------- Femund og Trysil ----------
  { id: 'glota', river: 'Gløta', area: 'Femund og Trysil', grade: 'III−', km: 2.2,
    put: ['Femunden', 61.935, 11.87], take: ['Gløtberget', 61.9348, 11.8293],
    gauge: { id: '311.4.0', unit: 'q', levels: { min: 15, low: 20, high: 45 } },
    note: 'Fem lange stryk med rolig vann mellom: fin treningselv. Grunt helt i starten. Går på nesten all vannføring.', approx: true },
  { id: 'trysilelva', river: 'Trysilelva', area: 'Femund og Trysil', grade: 'II–III', km: 21.4,
    put: ['Galten', 61.8904, 11.7584], take: ['Bjørkøya', 61.7271, 11.6843],
    gauge: { id: '311.4.0', unit: 'q', levels: { low: 25, high: 50 } },
    note: 'Populær for nybegynnere og klubber: middels lange stryk med rolige partier. Elvbrua er høydepunktet.' },
  { id: 'romoaa', river: 'Rømoåa', area: 'Femund og Trysil', grade: 'IV+', km: 1.9,
    put: ['Åsgamlesætra', 61.6317, 12.0634], take: ['Røa', 61.609, 12.0422],
    gauge: { id: '311.460.0', unit: 'q', levels: { low: 8.1, high: 11.4 } },
    note: 'Bratt og teknisk med flere obligatoriske bæringer (10, 15 og 30 m). Finn ut på forhånd hvor du skal ta ut. Mest stabilt vann om våren.' },

  // ---------- Valdres og Land ----------
  { id: 'etna-ovre', river: 'Etna', section: 'øvre', area: 'Valdres og Land', grade: 'IV− / III−', km: 6.4,
    put: ['Etnsenn', 61.1184, 9.5015], take: ['Brendebrua', 61.062, 9.545],
    gauge: { id: '12.70.0', unit: 'q', levels: { min: 11, low: 16, high: 32, max: 41 } },
    note: 'Lavvolum med små drops og tekniske stryk; obligatorisk bæring av et 25 m fall. Veien opp er stengt til ca. 1. juni. Måleren er langt nede og får også vann fra Rotvolla og Dalselvi.' },
  { id: 'etna-brendebrua', river: 'Etna', section: 'Brendebrua–Flatøygarden', area: 'Valdres og Land', grade: 'IV–IV+', km: 12.3,
    put: ['Brendebrua', 61.062, 9.545], take: ['Flatøygarden', 60.9687, 9.6208],
    gauge: { id: '12.70.0', unit: 'q', levels: { min: 16, low: 21, high: 41 } },
    note: 'Mer vann etter Rotvolla: kraftige stryk, stoppere og fall. Brennevinsklypa og fallet rett under brua må vurderes.' },
  { id: 'etna-midtre', river: 'Etna', section: 'midtre', area: 'Valdres og Land', grade: 'I–IV', km: 9.6,
    put: ['Espeset', 60.9557, 9.628], take: ['Bruflat', 60.8897, 9.6365],
    gauge: { id: '12.70.0', unit: 'q', levels: { min: 16, low: 21, high: 41 } },
    note: 'Lite juv med kraftig stryk ved Espeset, så roligere ned mot Bruflat.' },
  { id: 'etna-nedre', river: 'Etna', section: 'nedre', area: 'Valdres og Land', grade: 'III', km: 2.9,
    put: ['Høljerast', 60.8271, 9.7973], take: ['Kvernstugu', 60.8382, 9.8474],
    gauge: { id: '12.70.0', unit: 'q', levels: { min: 16 } },
    note: 'Mange stoppere, terskler og små drops på fjell. Går når de øvre delene går.' },
  { id: 'rotvolla', river: 'Rotvolla', area: 'Valdres og Land', grade: 'II–IV+', km: 6.4,
    put: ['Bergskardstølen', 61.0846, 9.576], take: ['Brendebrua', 61.062, 9.545],
    gauge: { id: '12.70.0', unit: 'q', indirect: true, levels: { low: 32, high: 41 } }, own: { low: 6, high: 8 },
    note: 'Starter som en fin fjelltur før juvet med fall, drops og blokkerte stryk. Det første store fallet kommer brått, med få og små bakevjer foran.' },
  { id: 'dokka', river: 'Dokka', area: 'Valdres og Land', grade: 'III− / IV−', km: 7.5,
    put: ['Grønvold bru', 60.97, 10.0903], take: ['Kinn (dammen)', 60.9354, 10.1291],
    gauge: { id: '12.8.0', unit: 'q', levels: { low: 10, high: 15 } },
    note: 'Juv med små fall, blokkerte stryk og trange partier. Kjøres oftest rundt 11 m³/s; på mye vann er det vanskelig å speide. Langt til vei.' },
  { id: 'synna', river: 'Synna', area: 'Valdres og Land', grade: 'IV', km: 9,
    put: ['Rognstadsætra', 61.0634, 9.921], take: ['Fagerlund', 61.0003, 10.0157],
    gauge: { id: '12.70.0', unit: 'q', indirect: true, levels: { min: 45 } },
    note: 'Vannet er ført bort til Dokkfløyvatnet, så elva går bare ved snøsmelting eller mye regn over et stort område. Etna bør ha over 45 m³/s og Grønvold bru over 27. Fall opp til 10 m.' },
  { id: 'revaa', river: 'Revåa', area: 'Valdres og Land', grade: 'IV−', km: 12.1,
    put: ['Revsjøen', 61.272, 9.61], take: ['Dokkvatnet', 61.22, 9.8],
    own: { low: 11, high: 16 },
    note: 'Mange korte stryk og små drops. Ingen måler og vanskelig å forutsi. Svært langt å bære til vei.', approx: true },
  { id: 'holera', river: 'Hølera', area: 'Valdres og Land', grade: '?', km: 4,
    put: ['Bukfyll', 60.7278, 9.4788], take: ['samløpet med Bøvi (Engan)', 60.7407, 9.5474],
    gauge: { id: '12.171.0', unit: 'q' },
    note: 'Lite kjent perle med fine sklier og stryk på fjell. Guiden oppgir ikke nivå.' },
  { id: 'bovi', river: 'Bøvi', area: 'Valdres og Land', grade: '?', km: 6,
    put: ['Ellingsætri', 60.7627, 9.4448], take: ['samløpet med Hølera (Engan)', 60.7407, 9.5474],
    gauge: { id: '12.171.0', unit: 'q', indirect: true },
    note: 'Første gang padlet i 2012. Sklier og stryk på fjell. Guiden oppgir ikke nivå.' },
  { id: 'urula', river: 'Urula', area: 'Valdres og Land', grade: 'IV−', km: 4.8,
    put: ['brua under Storruste', 60.542, 9.8082], take: ['Fossholm', 60.5517, 9.9038],
    gauge: { id: '12.209.0', unit: 'q', levels: { min: 8, low: 9.4, high: 21, max: 34.8 } },
    note: 'Variert fjellelv i små juv: sklier, drops og blokkerte stryk. Noen stoppere blir svært kraftige på mye vann.' },
  { id: 'aslielva', river: 'Åslielva', area: 'Valdres og Land', grade: 'IV', km: 6.3,
    put: ['Åsli', 60.6346, 9.6096], take: ['Nerby', 60.6185, 9.7182],
    gauge: { id: '12.209.0', unit: 'q', indirect: true, levels: { min: 39, low: 45, high: 58, max: 82 } }, own: { low: 9, high: 15 },
    note: 'Mange lange sklier med små drops. Urula-måleren er langt nede og samler tre elver.' },
  { id: 'aurdola', river: 'Aurdøla', area: 'Valdres og Land', grade: 'V−', km: 2.4,
    put: ['Fjellelva', 60.535, 9.705], take: ['samløpet med Urula', 60.548, 9.745],
    gauge: { id: '12.209.0', unit: 'q', indirect: true, levels: { min: 7.2, low: 8.6, high: 15.5, max: 31 } },
    note: 'Svært bratt fjellelv med fall og sklier tett i tett; speid lange strekk av gangen. Urula-måleren samler tre elver; best når vannet er på vei ned etter regn.', approx: true },
  { id: 'smadola', river: 'Smådøla', area: 'Valdres og Land', grade: 'IV', km: 3.9,
    put: ['Storli', 60.993, 8.64], take: ['Øynannstølen', 60.9648, 8.6573],
    note: 'Fall og drops på rekke i åpent fjellandskap. Vanskelig å treffe vannet: et lite vindu rett etter at det meste av snøen har smeltet tidlig i juni, eller etter regn.', approx: true },

  // ---------- Hallingdal ----------
  { id: 'hemsil-ovre', river: 'Hemsil', section: 'Eikredammen–Grønlie', area: 'Hallingdal', grade: 'II–III', km: 8,
    put: ['Eikredammen', 60.7835, 8.7442], take: ['Grønlie', 60.7451, 8.839],
    own: { low: 12 },
    note: 'Regulert: trenger mye mer vann enn delen ned mot Gol. Juni gir best sjanse.' },
  { id: 'hemsil-nedre', river: 'Hemsil', section: 'Grønlie–Gol', area: 'Hallingdal', grade: 'IV–V', km: 7.9,
    put: ['Grønlie', 60.7451, 8.839], take: ['Gol', 60.7097, 8.9184],
    own: { low: 12 },
    note: 'Noe av det beste sammenhengende hvitvannet i landet når det går, med fall, blokkerte stryk og en svær bæring. Svært vanskelig å komme seg ut de siste 700 m før Gol.' },
  { id: 'morkedola', river: 'Mørkedøla', area: 'Hallingdal', grade: 'III–V', km: 10,
    put: ['Storeskar', 60.8879, 8.3403], take: ['Tuv', 60.8791, 8.4842],
    gauge: { id: '12.215.0', unit: 'q', levels: { min: 8, low: 10, high: 16, max: 20 } },
    note: 'Sammenhengende stryk og små drops; flere fall nederst og obligatorisk bæring av Rjukandefoss. Ser den lav ut fra veien, er den lav.' },
  { id: 'grondola', river: 'Grøndøla', area: 'Hallingdal', grade: 'IV', km: 6.2,
    put: ['Tuvastølen', 60.965, 8.335], take: ['Heggestad', 60.9296, 8.3984],
    note: 'Korte, bratte stryk og sklier. Sjelden padlet, ofte bra på lite vann. Guiden oppgir ikke måler.', approx: true },

  // ---------- Numedal og Sigdal ----------
  { id: 'numedalslagen-ovre', river: 'Numedalslågen', section: 'Dagali, øvre', area: 'Numedal og Sigdal', grade: 'II–IV', km: 7.2,
    put: ['Ossjøen', 60.3821, 8.2639], take: ['Nysetre', 60.4, 8.36],
    gauge: { id: '15.79.0', unit: 'q', levels: { low: 12, high: 20 } },
    note: 'Stor elv med bratte, lange stryk og lange flate partier. Best på ganske mye vann, men mye vennligere før og etter flomukene.', approx: true },
  { id: 'numedalslagen-nedre', river: 'Numedalslågen', section: 'Dagali, nedre', area: 'Numedal og Sigdal', grade: 'III–IV', km: 5.8,
    put: ['Nysetre', 60.4, 8.36], take: ['Dagali bru', 60.4115, 8.4409],
    gauge: { id: '15.79.0', unit: 'q', levels: { low: 16, high: 40 } },
    note: 'Kraftig stryk ved Ismarfoss. Tåler mer vann enn øvre del.', approx: true },
  { id: 'eidsaa', river: 'Eidsåa', area: 'Numedal og Sigdal', grade: 'IV / VI', km: 5.5,
    put: ['Sørset (Hågåset)', 60.1598, 8.9195], take: ['Bolkan (Eidsåe bru)', 60.1442, 9.0088],
    gauge: { id: '16.128.0', unit: 'h', indirect: true }, own: { low: 5, high: 7 },
    note: 'Øvre del: bratte, blokkerte stryk i V-dal (5–7 m³/s). Nedre: smalt med tre høye fall (4–5 m³/s). Austbygdåi bør ligge rundt 200,50 m; Lure er en bedre indikator.' },
  { id: 'eggedola', river: 'Eggedøla', area: 'Numedal og Sigdal', grade: 'V', km: 10.1,
    put: ['Sagfoss', 60.2953, 9.2355], take: ['Eggedal', 60.2462, 9.3573],
    gauge: { id: '12.178.0', unit: 'q', indirect: true }, own: { low: 5, high: 8 },
    note: 'Store fall, sklier og flere obligatoriske bæringer. Måleren er 35 km nedenfor ut av Soneren: når været er stabilt er ca. 20 m³/s der bra.' },
  { id: 'nedalselva', river: 'Nedalselva', area: 'Numedal og Sigdal', grade: 'III / V', km: 4.8,
    put: ['Halsteinrud', 60.1207, 9.3506], take: ['Helgeset', 60.1395, 9.3851],
    gauge: { id: '12.178.0', unit: 'q', indirect: true, levels: { min: 10 } }, own: { low: 4, high: 6 },
    note: 'Lite juv med fall. Alvorlige sifonger: ikke svøm. Trenger lite vann.' },

  // ---------- Telemark ----------
  { id: 'austbygdai-ovre', river: 'Austbygdåi', section: 'øvre', area: 'Telemark', grade: 'II–IV−', km: 12.8,
    put: ['Kongsbergseter', 60.1337, 8.5184], take: ['Nyland', 60.117, 8.7177],
    gauge: { id: '16.128.0', unit: 'q', levels: { min: 20, low: 27, high: 45 } },
    note: 'Grusstryk med et kort brattere parti på fjell. Over 55 cm på måleren kan graderingen gå opp ett nivå.' },
  { id: 'austbygdai-midtre', river: 'Austbygdåi', section: 'midtre', area: 'Telemark', grade: 'IV−', km: 8.2,
    put: ['Nyrud', 60.114, 8.725], take: ['Hagen', 60.06, 8.79],
    gauge: { id: '16.128.0', unit: 'q', levels: { min: 11, low: 17, high: 27 } },
    note: 'Sklier, drops og fall i små juv; obligatorisk bæring av gigantsklie som ender i et 9 m fall.', approx: true },
  { id: 'austbygdai-nedre', river: 'Austbygdåi', section: 'nedre', area: 'Telemark', grade: 'IV+', km: 8.6,
    put: ['Hagen', 60.06, 8.79], take: ['Austbygd', 59.996, 8.829],
    gauge: { id: '16.128.0', unit: 'q', levels: { min: 7.3, low: 10.5, high: 20 } },
    note: 'Store sklier og fall, underskjæringer og et ukjørbart parti i lukket juv før Austbygd. Har litt av alt.', approx: true },
  { id: 'goyst', river: 'Gøyst', area: 'Telemark', grade: 'IV / III', km: 7.8,
    put: ['Nyset', 59.9815, 8.8945], take: ['Atrå', 59.9881, 8.7353],
    gauge: { id: '16.128.0', unit: 'h', indirect: true, levels: { min: 200.5 } }, own: { low: 10, high: 15 },
    note: 'Regulert: alt vannet kommer fra bekker under dammen. Lange stryk, drops og kjempesklier mot slutten. Manuell måler (bolter på feil side): 0,85–1,05 m, minst 0,73.' },
  { id: 'mar', river: 'Mår', area: 'Telemark', grade: 'IV', km: 8.3,
    put: ['Steinsbøle', 60.0795, 8.6409], take: ['Flåten', 60.0413, 8.743],
    gauge: { id: '16.128.0', unit: 'h', indirect: true, levels: { min: 200.5 } }, own: { low: 9, high: 12 },
    note: 'Regulert, vannet kommer fra bekkene under dammen. Sklier, drops og sammenhengende blokkerte stryk; «Homerun» kan kjøres på mange nivåer.' },
  { id: 'skirva', river: 'Skirva', area: 'Telemark', grade: 'III / IV', km: 10.5,
    put: ['Bakkåsen', 59.9111, 9.0311], take: ['Hovin', 59.8524, 9.0286],
    gauge: { id: '15.21.0', unit: 'q', indirect: true, levels: { low: 13 } }, own: { low: 8, high: 15 },
    note: 'Sammenhengende stryk med noen drops; partiet fra Hovin bru er best. Følger Jondalselva godt; Austbygdåi over 200,55 m styrker det.' },
  { id: 'bjorvassai', river: 'Bjørvassåi', area: 'Telemark', grade: 'IV', km: 7.2,
    put: ['Lonin', 59.8802, 9.0678], take: ['Fosso', 59.8242, 9.083],
    gauge: { id: '16.128.0', unit: 'q', indirect: true }, own: { low: 10, high: 15 },
    note: 'Drops og sklier på fjell i åpent terreng: et lettere alternativ til de andre Telemark-elvene. Trenger vårflom eller mye regn.' },
  { id: 'byrteai', river: 'Byrteåi', area: 'Telemark', grade: 'IV / V', km: 6,
    put: ['Listøyl', 59.575, 7.815], take: ['Haugen (Byrtevatn)', 59.552, 7.822],
    own: { low: 4, high: 6 },
    note: 'Blokkerte stryk, sklier og fall opp til 10 m, alt på fjell. Manuell måler ved Svelgen: 1,95–2,05 m. Best når snøen i fjellet nesten er borte.', approx: true },
  { id: 'skogsaa', river: 'Skogsåa', area: 'Telemark', grade: 'IV', km: 12.8,
    put: ['Sønnlandsvatnet', 59.7111, 8.8498], take: ['Koparviken', 59.6249, 8.9528],
    gauge: { id: '16.155.0', unit: 'q', levels: { min: 5.4, low: 8.3, high: 19 } },
    note: 'Ofte den første Telemark-elva om våren. Lange stryk, drops og sklier; to betongveier i elveleiet etter Brenneveltåsen der vannet går under. Nedre del trenger litt mer vann.' },
  { id: 'hjuksa', river: 'Hjuksa', area: 'Telemark', grade: 'IV', km: 3.1,
    put: ['Vårbumoen', 59.5242, 9.3705], take: ['Tveitan', 59.5177, 9.3165],
    gauge: { id: '15.21.0', unit: 'q', indirect: true, levels: { min: 11 } }, own: { low: 5, high: 8 },
    note: 'Smalt juv med trange renner, drops og blokkerte stryk. Fra den nedre brua skal det se ganske lavt ut; velg heller for lite enn for mye.' },

  // ---------- Kongsberg og Drammen ----------
  { id: 'jondalselva-ovre', river: 'Jondalselva', section: 'øvre', area: 'Kongsberg og Drammen', grade: 'III / IV', km: 7.9,
    put: ['Buvatnet', 59.835, 9.58], take: ['Myra', 59.775, 9.575],
    gauge: { id: '15.21.0', unit: 'q', levels: { min: 8, low: 11, high: 16 } },
    note: 'Drops, sklier og stryk med noen flate partier. Måleren er nedenfor Stordalen.', approx: true },
  { id: 'jondalselva-nedre', river: 'Jondalselva', section: 'nedre', area: 'Kongsberg og Drammen', grade: 'III', km: 3,
    put: ['Saga', 59.706, 9.5603], take: ['Hagen', 59.6895, 9.575],
    gauge: { id: '15.21.0', unit: 'q', levels: { low: 15 } },
    note: 'Lette, sammenhengende stryk og stoppere. Legg igjen en lapp i bilen ved innsettet (avtale med grunneieren).' },
  { id: 'kopperbergselva', river: 'Kopperbergselva', area: 'Kongsberg og Drammen', grade: 'IV / IV−', km: 2.8,
    put: ['Bratt', 59.6327, 9.5516], take: ['Saggrenda', 59.6328, 9.6026],
    gauge: { id: '15.21.0', unit: 'q', indirect: true, levels: { min: 10, low: 12 } },
    note: 'Kveldstur i et lite juv med sklier og fall. Ingen egen måler; er Jondalselva 7 m³/s og synkende uten regn, er det uinteressant.' },
  { id: 'bingselva', river: 'Bingselva', area: 'Kongsberg og Drammen', grade: 'III–IV', km: 8.8,
    put: ['Svartbekk', 59.8749, 9.7143], take: ['Steinsrud bru', 59.8648, 9.8338],
    gauge: { id: '12.193.0', unit: 'q', indirect: true }, own: { low: 7 },
    note: 'Raske IV-stryk med lange sklier og drops på fjell, og noen flate partier. Følger Fiskum og Jondalselva. Sklier og hull blir kraftige på mye vann.' },
  { id: 'dorja', river: 'Dørja', area: 'Kongsberg og Drammen', grade: 'IV−', km: 11,
    put: ['Dørsjø', 59.7464, 9.7133], take: ['Eik', 59.7252, 9.8426],
    gauge: { id: '12.193.0', unit: 'q', indirect: true, levels: { min: 4 } }, own: { low: 8, high: 12 },
    note: 'Godt bevart hemmelighet nær Oslo: små drops og sklier, smalere og vanskeligere mot slutten. Langt å bære ut.' },

  // ---------- Oslo og Akershus ----------
  { id: 'lysakerelva', river: 'Lysakerelva', area: 'Oslo og Akershus', grade: 'II–IV', km: 6.5,
    put: ['Fossum', 59.9605, 10.6245], take: ['Lysaker', 59.9134, 10.6371],
    gauge: { id: '7.29.0', unit: 'q', levels: { min: 8, low: 12, high: 18 } },
    note: 'Nybegynnerdel øverst, fossene mellom Grinidammen og Solfossen (best 9–12 m³/s), så sammenhengende stryk mot tunnelen: sjekk at den er fri for trær. Måleren er ved utløpet.' },
  { id: 'hakadalselva', river: 'Hakadalselva', area: 'Oslo og Akershus', grade: 'II+', km: 4.8,
    put: ['Stryken', 60.1642, 10.7201], take: ['Varpet', 60.1471, 10.7825],
    gauge: { id: '2.461.0', unit: 'q', levels: { min: 11, low: 13, high: 20 } },
    note: 'Lange stryk og lekeplasser nær Oslo. Kan ikke få for mye vann, men bruene kan bli for lave. Måleren er langt nede.' },
];
