import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildWorld } from '../site/js/geo/world.js';

const world = buildWorld(JSON.parse(readFileSync(new URL('../site/data/countries-50m.json', import.meta.url))));

test('Palestine, Taiwan and Kosovo are units of their own', () => {
  assert.equal(world.get('275')?.name, 'Palestine');
  assert.equal(world.get('158')?.name, 'Taiwan');
  assert.equal(world.get('KOS')?.name, 'Kosovo');
});

test('places that are not states are folded into the state they belong to', () => {
  for (const [folded, state, name] of [['SOL', '706', 'Somalia'], ['CYN', '196', 'Cyprus'], ['KAS', '356', 'India'], ['IOA', '036', 'Australia']]) {
    assert.equal(world.has(folded), false, `${folded} must not be a unit`);
    assert.equal(world.get(state)?.name, name);
  }
});

test('the only unit without an ISO numeric code is Kosovo', () => {
  assert.deepEqual([...world.keys()].filter(key => !/^\d{3}$/.test(key)), ['KOS']);
});

const inRing = (ring, x, y) => {
  let inside = false;
  for (let i = 0, j = ring.length / 2 - 1; i < ring.length / 2; j = i++) {
    const [xi, yi, xj, yj] = [ring[2 * i], ring[2 * i + 1], ring[2 * j], ring[2 * j + 1]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const countryAt = (x, y) => [...world.values()].filter(country => country.polygons.some(([ring]) => inRing(ring, x, y))).map(country => country.name);

test('the borders follow the UN view: Crimea, the Golan and all of Western Sahara', () => {
  const expected = { Simferopol: [34.1, 44.95, 'Ukraine'], Sevastopol: [33.52, 44.6, 'Ukraine'], Quneitra: [35.82, 33.13, 'Syria'], Katzrin: [35.69, 32.99, 'Syria'], Laayoune: [-13.2, 27.15, 'W. Sahara'], Smara: [-11.67, 26.74, 'W. Sahara'] };
  for (const [place, [x, y, name]] of Object.entries(expected)) assert.deepEqual(countryAt(x, y), [name], place);
});

test('the UN view leaves the rest alone', () => {
  const expected = { Moscow: [37.6, 55.7, 'Russia'], Kyiv: [30.5, 50.45, 'Ukraine'], Tiberias: [35.53, 32.79, 'Israel'], Haifa: [35, 32.8, 'Israel'], Agadir: [-9.6, 30.4, 'Morocco'] };
  for (const [place, [x, y, name]] of Object.entries(expected)) assert.deepEqual(countryAt(x, y), [name], place);
});
