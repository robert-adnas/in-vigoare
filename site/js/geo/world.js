// Turns the Natural Earth topology into the app's world: one entry per country, keyed by a stable code.
// The key is what stories and lenses refer to (ISO 3166-1 numeric, kept as a string: "422" is Lebanon).

import { readTopology } from './topojson.js';
import { applyUnView } from './un-view.js';

// Natural Earth draws these as separate units, but they are not countries. Each is folded into the state it belongs
// to, so the map has no unit that is only there because of who controls the ground today.
// Keys are Natural Earth's names; values are the ISO 3166-1 numeric code of the state they join.
const FOLDED_INTO = {
  'Somaliland': '706', // Somalia
  'N. Cyprus': '196', // Cyprus
  'Indian Ocean Ter.': '036', // Australia (Christmas and Cocos Islands)
  'Siachen Glacier': '356', // India, which holds the glacier
};

// Kosovo has no ISO 3166-1 numeric code but is recognised by about a hundred states, so it stays a unit under
// the code the EU and the IMF use for it. Palestine (275) and Taiwan (158) have ISO codes and are units as well.
const CODES_WITHOUT_ISO = {
  'Kosovo': 'KOS',
};

const pointCount = polygons => polygons.reduce((n, polygon) => n + polygon[0].length, 0);

/** @returns {Map<string, { key: string, name: string, polygons: Float32Array[][] }>} */
export function buildWorld(topology) {
  const world = new Map();
  const folded = [];
  for (const feature of readTopology(topology)('countries')) {
    const name = feature.properties.name;
    if (FOLDED_INTO[name]) {
      folded.push({ key: FOLDED_INTO[name], polygons: feature.polygons });
      continue;
    }
    const key = feature.id ?? CODES_WITHOUT_ISO[name];
    if (!key) throw new Error(`"${name}" has no ISO code and no fallback in CODES_WITHOUT_ISO or FOLDED_INTO`);

    const known = world.get(key);
    if (!known) {
      world.set(key, { key, name, polygons: feature.polygons });
    } else {
      // Two units under one code (Ashmore and Cartier Islands share 036 with Australia): one country, the bigger name.
      if (pointCount(feature.polygons) > pointCount(known.polygons)) known.name = name;
      known.polygons = known.polygons.concat(feature.polygons);
    }
  }
  // Folded last, so the state's own name always stays.
  for (const { key, polygons } of folded) {
    const state = world.get(key);
    if (!state) throw new Error(`a unit is folded into "${key}", which is not in the topology`);
    state.polygons = state.polygons.concat(polygons);
  }
  return applyUnView(world);
}

/**
 * The polygons of a country that make up a place. With a `box` ([lonMin, latMin, lonMax, latMax]) only the
 * polygons that start inside it count: that is how Svalbard is told apart from the rest of Norway.
 */
export function polygonsOfPlace(world, { country, box }) {
  const polygons = world.get(country)?.polygons ?? [];
  if (!box) return polygons;
  const [lonMin, latMin, lonMax, latMax] = box;
  return polygons.filter(([exterior]) => exterior[0] >= lonMin && exterior[0] <= lonMax && exterior[1] >= latMin && exterior[1] <= latMax);
}
