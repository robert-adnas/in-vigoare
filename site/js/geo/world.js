// Turns the Natural Earth topology into the app's world: one entry per country, keyed by a stable code.
// The key is what stories and lenses refer to (ISO 3166-1 numeric, kept as a string: "422" is Lebanon).

import { readTopology } from './topojson.js';

// Places Natural Earth draws as separate units but ISO gives no numeric code. Keys are Natural Earth's own.
const CODES_WITHOUT_ISO = {
  'Kosovo': 'KOS',
  'Somaliland': 'SOL',
  'N. Cyprus': 'CYN',
  'Indian Ocean Ter.': 'IOA',
  'Siachen Glacier': 'KAS',
};

const pointCount = polygons => polygons.reduce((n, polygon) => n + polygon[0].length, 0);

/** @returns {Map<string, { key: string, name: string, polygons: Float32Array[][] }>} */
export function buildWorld(topology) {
  const world = new Map();
  for (const feature of readTopology(topology)('countries')) {
    const name = feature.properties.name;
    const key = feature.id ?? CODES_WITHOUT_ISO[name];
    if (!key) throw new Error(`"${name}" has no ISO code and no fallback in CODES_WITHOUT_ISO`);

    const known = world.get(key);
    if (!known) {
      world.set(key, { key, name, polygons: feature.polygons });
    } else {
      // Two units under one code (Ashmore and Cartier Islands share 036 with Australia): one country, the bigger name.
      if (pointCount(feature.polygons) > pointCount(known.polygons)) known.name = name;
      known.polygons = known.polygons.concat(feature.polygons);
    }
  }
  return world;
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
