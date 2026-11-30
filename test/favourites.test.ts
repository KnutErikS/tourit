import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addPlace, daySummary, defaultPlaceName, groupFavourites, MAX_PLACES, newSince, NO_FAVOURITES, placeAt, readFavourites, removePlace, renamePlace, toggleRegion,
  type DayStep,
} from '../src/domain/favourites.ts';

test('readFavourites keeps only valid entries', () => {
  assert.deepEqual(readFavourites(null), NO_FAVOURITES);
  assert.deepEqual(readFavourites({ regions: [3010, 3010, 'x', 1.5], places: [{ id: 'a', name: 'Topp', lat: 69, lng: 20, elev: 900 }, { id: 'b', name: 'x' }] }),
    { regions: [3010], places: [{ id: 'a', name: 'Topp', lat: 69, lng: 20, elev: 900 }] });
});

test('regions toggle; places are unique by spot, renamed and removed', () => {
  let f = toggleRegion(NO_FAVOURITES, 3010);
  assert.deepEqual(f.regions, [3010]);
  assert.deepEqual(toggleRegion(f, 3010).regions, []);
  f = addPlace(f, { id: 'p1', name: 'Rundtinden', lat: 69.6, lng: 20.15 });
  assert.equal(addPlace(f, { id: 'p2', name: 'Same spot', lat: 69.6001, lng: 20.15 }).places.length, 1, '11 m away is the same place');
  assert.equal(placeAt(f, { lat: 69.6, lng: 20.1501 })?.id, 'p1');
  assert.equal(placeAt(f, { lat: 69.61, lng: 20.15 }), undefined);
  assert.equal(renamePlace(f, 'p1', '  Parkering  ').places[0].name, 'Parkering');
  assert.equal(renamePlace(f, 'p1', '   ').places[0].name, 'Rundtinden', 'an empty name keeps the old one');
  assert.deepEqual(removePlace(f, 'p1').places, []);
  let many = NO_FAVOURITES;
  for (let i = 0; i < MAX_PLACES + 3; i++) many = addPlace(many, { id: String(i), name: 'x', lat: 60 + i, lng: 10 });
  assert.equal(many.places.length, MAX_PLACES);
});

test('defaultPlaceName uses the nearest name', () => {
  assert.equal(defaultPlaceName([{ name: 'Blåuran', metres: 1455 }, { name: 'Rundtinden', metres: 150 }]), 'Rundtinden');
  assert.equal(defaultPlaceName([{ name: 'Rundtinden', metres: 594 }]), 'Ved Rundtinden');
  assert.equal(defaultPlaceName([]), 'Mitt sted');
});

const H = 3_600_000;
const step = (h: number, s: Partial<DayStep>): DayStep => ({ time: h * H, hours: 1, temp: -5, wind: 4, snowCm: 0, rainMm: 0, ...s });

test('daySummary: min/max inside the window, precipitation counted in part', () => {
  const steps = [
    step(0, { temp: -9, wind: 3 }),
    step(1, { temp: -4, wind: 11, gust: 17, snowCm: 2.4 }),
    step(2, { temp: 1, hours: 6, rainMm: 6 }), // 6 h of rain, half inside a window ending at 5
    step(8, { temp: 5 }), // outside
  ];
  const d = daySummary(steps, 0, 5 * H)!;
  assert.equal(d.tMin, -9);
  assert.equal(d.tMax, 1);
  assert.equal(d.windMax, 11);
  assert.equal(d.gustMax, 17);
  assert.equal(d.snowCm, 2.4);
  assert.equal(d.rainMm, 3);
  assert.equal(daySummary(steps, 20 * H, 30 * H), null);
});

test('newSince: nothing new before a first visit', () => {
  const obs = [{ time: 10 }, { time: 20 }];
  assert.deepEqual(newSince(obs, null), []);
  assert.deepEqual(newSince(obs, 15), [{ time: 20 }]);
});

test('groupFavourites puts places under their region, in the list order', () => {
  const f = {
    regions: [3010],
    places: [
      { id: 'a', name: 'Rundtinden', lat: 1, lng: 1 },
      { id: 'b', name: 'Parkering', lat: 1, lng: 1 },
      { id: 'c', name: 'Gaustatoppen', lat: 2, lng: 2 },
      { id: 'd', name: 'Ute på havet', lat: 3, lng: 3 },
    ],
  };
  const regionOf = (p: { lat: number }) => (p.lat === 1 ? 3010 : p.lat === 2 ? 3035 : null);
  const groups = groupFavourites(f, regionOf, (a, b) => b - a); // e.g. highest danger first
  assert.deepEqual(groups.map((g) => [g.region, g.starred, g.places.map((p) => p.name)]), [
    [3035, false, ['Gaustatoppen']],
    [3010, true, ['Parkering', 'Rundtinden']],
    [null, false, ['Ute på havet']],
  ]);
});
