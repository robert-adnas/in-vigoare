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
