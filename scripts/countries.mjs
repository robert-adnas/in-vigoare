// Finds the code a story needs in its "country" field.
//   npm run country -- leban     → 422  Lebanon
//   npm run country              → every country in the geometry
// Names are the English ones from Natural Earth.

import { readWorld } from './build.mjs';

const query = process.argv.slice(2).join(' ').trim().toLowerCase();
const world = await readWorld();
const matches = [...world.values()]
  .filter(country => country.name.toLowerCase().includes(query))
  .sort((a, b) => a.name.localeCompare(b.name));

if (!matches.length) {
  console.log(`No country matches "${query}". Try a part of its English name.`);
  process.exitCode = 1;
}
for (const country of matches) console.log(`${country.key.padEnd(4)} ${country.name}`);
