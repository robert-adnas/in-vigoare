// content/stories/*.md → site/data/stories.json
//
// Reads every story, checks it against the format (a story that breaks a rule stops the build and says where),
// and writes the single file the site loads. Run with `npm run build`; `npm run dev` runs it on every change.

import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

import { parseFrontmatter } from './lib/frontmatter.mjs';
import { parseBody, parseLink, inline, countWords } from './lib/markdown.mjs';
import { buildWorld, polygonsOfPlace } from '../site/js/geo/world.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STORIES_DIR = path.join(ROOT, 'content', 'stories');
const GEOMETRY = path.join(ROOT, 'site', 'data', 'countries-50m.json');
const OUTPUT = path.join(ROOT, 'site', 'data', 'stories.json');

// Headings with a fixed role. Every other "## " heading is an ordinary section of the story.
const TAKEAWAY = 'De ținut minte';
const SOURCES = 'Surse';

const WORDS = { min: 350, max: 900 }; // the agreed length is about 600 words; outside this range the build warns

/** Loads the geometry the stories are checked against. */
export async function readWorld() {
  return buildWorld(JSON.parse(await readFile(GEOMETRY, 'utf8')));
}

/** Reads and checks every story. Throws a single error that lists every problem found. */
export async function readStories() {
  const world = await readWorld();
  const files = (await readdir(STORIES_DIR)).filter(name => name.endsWith('.md')).sort();

  const stories = [];
  const problems = [];
  const warnings = [];

  for (const file of files) {
    const fail = message => problems.push(`content/stories/${file}: ${message}`);
    const warn = message => warnings.push(`content/stories/${file}: ${message}`);
    try {
      const story = readStory(await readFile(path.join(STORIES_DIR, file), 'utf8'), { world, fail, warn });
      if (story.id && story.year && file !== `${story.year}-${story.id}.md`) fail(`the file should be named ${story.year}-${story.id}.md (year and id from its front matter)`);
      if (stories.some(other => other.id === story.id)) fail(`the id "${story.id}" is already used by another story`);
      stories.push(story);
    } catch (error) {
      fail(error.message);
    }
  }

  if (problems.length) throw new Error(`${problems.length} problem${problems.length > 1 ? 's' : ''} in the stories:\n  ${problems.join('\n  ')}`);

  stories.sort((a, b) => a.year - b.year || a.title.localeCompare(b.title, 'ro'));
  return { stories, warnings };
}

/** Writes site/data/stories.json. */
export async function build({ quiet = false } = {}) {
  const { stories, warnings } = await readStories();
  await mkdir(path.dirname(OUTPUT), { recursive: true });
  await writeFile(OUTPUT, JSON.stringify({ stories }, null, 2) + '\n');

  if (!quiet) {
    const published = stories.filter(story => story.status === 'published').length;
    for (const warning of warnings) console.warn(`warning  ${warning}`);
    console.log(`stories  ${stories.length} in total, ${published} published, ${stories.length - published} planned → site/data/stories.json`);
  }
  return { stories, warnings };
}

/**
 * One story file → the object the site uses. Problems are reported through `fail` (they stop the build)
 * and `warn` (they do not), so that one run lists everything that is wrong with a story.
 */
export function readStory(source, { world, fail, warn }) {
  const { data, body, bodyLine } = parseFrontmatter(source);

  const text = key => (typeof data[key] === 'string' && data[key].trim() ? data[key].trim() : null);
  const numbers = (key, length) => (Array.isArray(data[key]) && data[key].length === length && data[key].every(Number.isFinite) ? data[key] : null);

  const story = {
    id: text('id'),
    status: text('status'),
    year: Number.isInteger(data.year) ? data.year : null,
    place: text('place'),
    title: text('title'),
    // ISO 3166-1 numeric codes keep their leading zeros ("064" is Bhutan), even when written without quotes.
    country: typeof data.country === 'number' ? String(data.country).padStart(3, '0') : text('country'),
    at: numbers('at', 2),
  };

  if (!story.id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(story.id)) fail('"id" is required: lowercase letters, digits and dashes (it becomes the address of the story)');
  if (!['published', 'planned'].includes(story.status)) fail('"status" must be "published" or "planned"');
  if (story.year === null) fail('"year" is required, as a whole number (the year the rule comes from)');
  if (!story.place) fail('"place" is required');
  if (!story.title) fail('"title" is required');

  const country = world.get(story.country);
  if (!country) fail(`"country" must be the code of a country in the geometry (ISO 3166-1 numeric, e.g. "422" for Lebanon), got ${JSON.stringify(data.country ?? null)}`);

  if ('box' in data) {
    story.box = numbers('box', 4);
    if (!story.box) fail('"box" must be [lonMin, latMin, lonMax, latMax]');
    else if (country && !polygonsOfPlace(world, story).length) fail(`"box" selects no part of ${country.name}`);
  }

  if (!story.at || !validPoint(story.at)) fail('"at" must be [longitude, latitude], e.g. [35.5, 33.9] for Beirut');
  else if (country && !nearCountry(country, story.at)) fail(`"at" ${JSON.stringify(story.at)} is nowhere near ${country.name}; longitude comes first, then latitude`);

  if (story.status !== 'published') return story;

  // A published story has the whole format.
  const verified = text('verified');
  if (!verified || !/^\d{4}-(0[1-9]|1[0-2])$/.test(verified)) fail('"verified" is required for a published story, as YYYY-MM (when the facts were last checked)');
  story.verified = verified;

  const center = numbers('map_center', 2);
  const widthKm = Number.isFinite(data.map_width_km) ? data.map_width_km : null;
  const caption = text('map_caption');
  if (!center || !validPoint(center)) fail('"map_center" must be [longitude, latitude]: the middle of the small map');
  if (!widthKm || widthKm < 100 || widthKm > 12000) fail('"map_width_km" must be the width of the small map in kilometres, between 100 and 12000');
  if (!caption) fail('"map_caption" is required: one sentence under the small map');
  const labels = (Array.isArray(data.map_labels) ? data.map_labels : []).map(entry => readLabel(entry, fail)).filter(Boolean);
  if (!labels.length) fail('"map_labels" needs at least one line, e.g. "  - Liban | 34.9, 33.9 | right"');
  story.map = { center, widthKm, caption, labels };

  const { lead, sections } = parseBody(body, bodyLine);
  if (lead.length !== 1) fail(`the story must open with exactly one paragraph before the first "## " heading (found ${lead.length})`);
  story.lead = inline(lead[0] ?? '');

  const takeaway = sections.find(section => section.heading === TAKEAWAY);
  const sources = sections.find(section => section.heading === SOURCES);
  const content = sections.filter(section => section !== takeaway && section !== sources);

  if (content.length < 3) fail(`a story needs at least three sections besides "${TAKEAWAY}" and "${SOURCES}" (found ${content.length})`);
  for (const section of content) {
    if (!section.paragraphs.length) fail(`line ${section.line}: the section "${section.heading}" is empty`);
    if (section.items.length) fail(`line ${section.line}: lists are only used under "## ${SOURCES}"`);
  }
  story.sections = content.map(section => ({ heading: section.heading, html: section.paragraphs.map(paragraph => `<p>${inline(paragraph)}</p>`).join('') }));

  if (!takeaway) fail(`the section "## ${TAKEAWAY}" is missing`);
  else if (takeaway.paragraphs.length !== 1 || takeaway.items.length) fail(`line ${takeaway.line}: "${TAKEAWAY}" must be a single sentence in a single paragraph`);
  story.takeaway = inline(takeaway?.paragraphs[0] ?? '');

  if (!sources) fail(`the section "## ${SOURCES}" is missing`);
  story.sources = (sources?.items ?? []).map(item => {
    const link = parseLink(item);
    if (!link) fail(`line ${sources.line}: every source must be "- [what it is](https://…)", got "${item}"`);
    return link;
  }).filter(Boolean);
  if (sources && story.sources.length < 2) fail(`line ${sources.line}: a story needs at least two sources`);

  story.words = countWords([lead[0] ?? '', ...content.flatMap(section => section.paragraphs), takeaway?.paragraphs[0] ?? ''].join(' '));
  if (story.words < WORDS.min || story.words > WORDS.max) warn(`${story.words} words; the format aims for about 600 (${WORDS.min} to ${WORDS.max})`);

  return story;
}

/** "Liban | 34.9, 33.9 | right" → { name, at: [lon, lat], align } */
function readLabel(entry, fail) {
  const [name, position, align = 'center'] = String(entry).split('|').map(part => part.trim());
  const at = (position ?? '').split(',').map(part => Number(part.trim()));
  if (!name || at.length !== 2 || !at.every(Number.isFinite) || !validPoint(at) || !['center', 'left', 'right'].includes(align)) {
    fail(`map label "${entry}" must look like "Name | longitude, latitude" with an optional "| left" or "| right"`);
    return null;
  }
  return { name, at, align };
}

const validPoint = ([lon, lat]) => lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90;

/**
 * True when the point is inside the country or within `reach` degrees of its outline (a capital on the coast
 * or on a border river can fall just outside a simplified outline).
 */
function nearCountry(country, [lon, lat], reach = 0.5) {
  let inside = false;
  for (const polygon of country.polygons) {
    for (const ring of polygon) {
      let ax = ring[ring.length - 2], ay = ring[ring.length - 1];
      for (let i = 0; i < ring.length; i += 2) {
        const bx = ring[i], by = ring[i + 1];
        if ((ay > lat) !== (by > lat) && lon < ax + ((lat - ay) / (by - ay)) * (bx - ax)) inside = !inside;
        if (distanceToSegment(lon, lat, ax, ay, bx, by) <= reach) return true;
        ax = bx;
        ay = by;
      }
    }
  }
  return inside;
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const along = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(px - (ax + along * dx), py - (ay + along * dy));
}

// Run directly: node scripts/build.mjs
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  build().catch(error => {
    console.error(`build failed\n${error.message}`);
    process.exitCode = 1;
  });
}
