import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFrontmatter } from '../scripts/lib/frontmatter.mjs';
import { parseBody, inline, parseLink, countWords } from '../scripts/lib/markdown.mjs';
import { readStories, readStory, readWorld } from '../scripts/build.mjs';

test('front matter: text, quoted text, numbers, arrays and lists', () => {
  const { data, body, bodyLine } = parseFrontmatter([
    '---',
    '# a comment',
    'title: Țara care nu se mai numără',
    'country: "064"',
    'year: 1932',
    'verified: 2026-12',
    'at: [35.5, -33.9]',
    'labels:',
    '  - Liban | 34.9, 33.9 | right',
    '  - Siria | 38.6, 35.0',
    '---',
    'Body.',
  ].join('\n'));
  assert.deepEqual(data, {
    title: 'Țara care nu se mai numără',
    country: '064',
    year: 1932,
    verified: '2026-12',
    at: [35.5, -33.9],
    labels: ['Liban | 34.9, 33.9 | right', 'Siria | 38.6, 35.0'],
  });
  assert.equal(body, 'Body.');
  assert.equal(bodyLine, 12);
});

test('front matter: comments after a value are dropped, a # inside quotes is kept', () => {
  const { data } = parseFrontmatter([
    '---',
    'id: liban            # the address of the story',
    'country: "422"       # ISO 3166-1 numeric',
    'title: "Articolul #5"',
    'at: [35.5, 33.9]     # longitude, latitude',
    'labels:              # names on the small map',
    '  - Liban | 34.9, 33.9 | right   # sits in the sea, west of the coast',
    '---',
  ].join('\n'));
  assert.deepEqual(data, { id: 'liban', country: '422', title: 'Articolul #5', at: [35.5, 33.9], labels: ['Liban | 34.9, 33.9 | right'] });
});

test('front matter: mistakes are reported with their line', () => {
  assert.throws(() => parseFrontmatter('title: x'), /must start with/);
  assert.throws(() => parseFrontmatter('---\ntitle: x\n'), /never closed/);
  assert.throws(() => parseFrontmatter('---\ntitle x\n---\n'), /line 2: expected "key: value"/);
  assert.throws(() => parseFrontmatter('---\nid: a\nid: b\n---\n'), /line 3: "id" is set twice/);
  assert.throws(() => parseFrontmatter('---\n  - stray\n---\n'), /line 2: a list item/);
});

test('markdown: a body splits into a lead and sections', () => {
  const { lead, sections } = parseBody('First line\nsecond line.\n\n## Regula\n\nOne.\n\nTwo.\n\n## Surse\n\n- [A](https://a.example)\n');
  assert.deepEqual(lead, ['First line second line.']);
  assert.deepEqual(sections.map(section => [section.heading, section.paragraphs, section.items]), [
    ['Regula', ['One.', 'Two.'], []],
    ['Surse', [], ['[A](https://a.example)']],
  ]);
});

test('markdown: anything outside the supported subset is an error, not a guess', () => {
  assert.throws(() => parseBody('# Title'), /line 1: only "## " headings/);
  assert.throws(() => parseBody('Text\n\n> quote', 10), /line 12: unsupported Markdown/);
  assert.throws(() => parseBody('- item'), /a list needs a "## " heading/);
});

test('markdown: inline text is escaped, then marked up', () => {
  assert.equal(inline('5 < 6 & „da” *chiar* **așa**'), '5 &lt; 6 &amp; „da” <em>chiar</em> <strong>așa</strong>');
  assert.equal(inline('vezi [sursa](https://example.org/a?b=1&c=2)'), 'vezi <a href="https://example.org/a?b=1&amp;c=2">sursa</a>');
  assert.equal(inline('[x](javascript:alert(1))'), '[x](javascript:alert(1))'); // only http(s) links become links
  assert.deepEqual(parseLink('[NPR](https://npr.org/x)'), { label: 'NPR', url: 'https://npr.org/x' });
  assert.equal(parseLink('NPR, https://npr.org/x'), null);
});

test('markdown: words are counted the way a reader counts them', () => {
  assert.equal(countWords('În 2017 a găsit 174.422, n-a mai numărat 6:5.'), 9);
});

test('the stories in content/ build without problems, oldest rule first', async () => {
  const { stories } = await readStories();
  assert.ok(stories.length > 0);
  assert.deepEqual(stories.map(story => story.year), stories.map(story => story.year).sort((a, b) => a - b));
  for (const story of stories.filter(story => story.status === 'published')) {
    assert.ok(story.sources.length >= 2, `${story.id} has sources`);
    assert.ok(story.takeaway, `${story.id} has a sentence to keep`);
  }
});

const check = async source => {
  const problems = [];
  readStory(source, { world: await readWorld(), fail: message => problems.push(message), warn: () => {} });
  return problems;
};

const planned = extra => `---\nid: test\nstatus: planned\nyear: 1900\nplace: Liban\ntitle: Titlu\n${extra}\n---\n`;

test('a story is checked against the map: known country, longitude before latitude', async () => {
  assert.deepEqual(await check(planned('country: "422"\nat: [35.5, 33.9]')), []);
  assert.deepEqual(await check(planned('country: 422\nat: [35.5, 33.9]')), []); // unquoted codes work too
  assert.match((await check(planned('country: "422"\nat: [33.9, 35.5]')))[0], /nowhere near Lebanon; longitude comes first/);
  assert.match((await check(planned('country: "999"\nat: [35.5, 33.9]')))[0], /"country" must be the code of a country/);
  assert.match((await check(planned('country: "578"\nat: [15.6, 78.2]\nbox: [100, 0, 110, 10]')))[0], /"box" selects no part of Norway/);
});

test('a published story must have the whole format', async () => {
  const problems = await check('---\nid: test\nstatus: published\nyear: 1900\nplace: Liban\ntitle: Titlu\ncountry: "422"\nat: [35.5, 33.9]\n---\n\nLead.\n\n## Una\n\nText.\n');
  const all = problems.join('\n');
  for (const expected of ['"verified" is required', '"map_center"', '"map_width_km"', '"map_caption"', '"map_labels"', 'at least three sections', '"## De ținut minte" is missing', '"## Surse" is missing']) {
    assert.ok(all.includes(expected), `missing problem: ${expected}\n${all}`);
  }
});
