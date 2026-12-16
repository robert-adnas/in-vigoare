// Entry point. Loads the stories and the geometry, then keeps the list, the map and the reading pane
// in step with the address:
//
//   (nothing) or #harta   the map and the list (on a wide screen, with the current story beside them)
//   #poveste-<id>         a story
//   #sublinieri           the recap: one sentence from every story
//
// Addresses are plain names on purpose: they survive on any host, including pages embedded in another site.

import { buildWorld } from './geo/world.js';
import { createWorldMap } from './map/world-map.js';
import { mountLocator } from './map/locator.js';
import { listView, storyView, notesView, messageView, storyHref, isPublished } from './views.js';

const SITE = 'Încă în vigoare';
const LAST_READ = 'inca-in-vigoare:last-read';

const app = document.getElementById('app');
const mapElement = document.getElementById('map');
const list = document.getElementById('list');
const pane = document.getElementById('pane');
const wide = matchMedia('(min-width: 900px)'); // the two-pane breakpoint of app.css

let stories = [];
let world = null;
let worldMap = null;
let locator = null;
let shown = null; // what the pane holds: { key, title, story? }
let homeScroll = 0; // where the list was when something was opened on a narrow screen

start();

async function start() {
  const geometry = load('data/countries-50m.json');
  geometry.catch(() => {}); // handled below, once the stories are on screen

  try {
    ({ stories } = await load('data/stories.json'));
  } catch {
    list.innerHTML = '<p class="notice">Poveștile nu s-au încărcat. Rulează <code>npm run build</code> și deschide site-ul printr-un server, de exemplu cu <code>npm run dev</code>.</p>';
    return;
  }

  list.innerHTML = listView(stories);
  addEventListener('hashchange', () => render({ navigated: true }));
  wide.addEventListener('change', () => render());
  linkListToMap();
  render();

  try {
    world = buildWorld(await geometry);
    // Optional, per machine: a file that is not in the repo (see .gitignore). A missing file is the normal case.
    const local = await import('./geo/local-view.js').catch(() => null);
    local?.applyLocalView(world);
  } catch {
    mapElement.innerHTML = '<p class="notice">Harta nu s-a încărcat.</p>';
    return;
  }
  worldMap = createWorldMap(mapElement, { world, stories, href: storyHref });
  worldMap.setCurrent(currentStory());
  showLocator();
}

async function load(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

// ── Address ──────────────────────────────────────────────────────────────

function readAddress() {
  const name = location.hash.slice(1);
  if (name === '' || name === 'harta') return { name: 'home' };
  if (name === 'sublinieri') return { name: 'notes' };
  if (name.startsWith('poveste-')) return { name: 'story', id: name.slice('poveste-'.length) };
  return { name: 'unknown' };
}

/** The story the map and the list point at: the last one opened, or the first one written. */
function currentStory() {
  let last = null;
  try {
    last = localStorage.getItem(LAST_READ);
  } catch {
    // storage can be unavailable (private mode, embedded pages); the first story is a fine default
  }
  const written = stories.filter(isPublished);
  return written.find(story => story.id === last) ?? written[0] ?? null;
}

function remember(story) {
  try {
    localStorage.setItem(LAST_READ, story.id);
  } catch {
    // see currentStory
  }
}

/** The next written story by year, wrapping around; null when there is nothing else to read. */
function nextAfter(story) {
  const written = stories.filter(isPublished);
  return written.length > 1 ? written[(written.indexOf(story) + 1) % written.length] : null;
}

// ── Rendering ────────────────────────────────────────────────────────────

function render({ navigated = false } = {}) {
  const address = readAddress();
  const requested = address.name === 'story' ? stories.find(story => story.id === address.id) : null;
  if (requested && isPublished(requested)) remember(requested);
  const current = currentStory();
  const isHome = address.name === 'home';

  let view = null;
  if (address.name === 'notes') {
    view = { key: 'notes', title: 'Sublinieri', html: () => notesView(stories) };
  } else if (requested && isPublished(requested)) {
    view = storyPage(requested);
  } else if (requested) {
    view = {
      key: `planned:${requested.id}`,
      title: requested.title,
      html: () => messageView('Povestea asta nu e scrisă încă', `„${requested.title}” (${requested.place}, ${requested.year}) e aleasă, dar nescrisă.`),
    };
  } else if (!isHome) {
    view = { key: 'missing', title: 'Pagină inexistentă', html: () => messageView('Pagina asta nu există', 'Adresa nu duce la nicio poveste.') };
  } else if (wide.matches && current) {
    view = storyPage(current); // beside the map there is always something to read
  }

  if (app.dataset.view === 'home' && !isHome) homeScroll = scrollY;
  app.dataset.view = isHome ? 'home' : 'pane';

  if ((view?.key ?? null) !== (shown?.key ?? null)) {
    shown = view;
    pane.innerHTML = view ? view.html() : '';
    pane.scrollTop = 0;
    showLocator();
  }

  if (navigated && !wide.matches) scrollTo(0, isHome ? homeScroll : 0);
  if (navigated && !isHome) pane.querySelector('h1')?.focus({ preventScroll: true });

  document.title = view && !isHome ? `${view.title} | ${SITE}` : SITE;

  for (const row of list.querySelectorAll('[data-story]')) {
    const isCurrent = row.dataset.story === current?.id;
    row.classList.toggle('is-current', isCurrent);
    if (isCurrent && shown?.story === current) row.setAttribute('aria-current', 'page');
    else row.removeAttribute('aria-current');
  }
  worldMap?.setCurrent(current);
}

function storyPage(story) {
  return { key: `story:${story.id}`, title: story.title, story, html: () => storyView(story, nextAfter(story)) };
}

/** Draws the small map of the story in the pane. Called again when the geometry arrives after the text. */
function showLocator() {
  locator?.destroy();
  locator = null;
  const target = pane.querySelector('.locator');
  if (target && world && shown?.story) locator = mountLocator(target, { world, story: shown.story });
}

/** Pointing at a line of the list names its place on the map. */
function linkListToMap() {
  const idAt = target => target.closest?.('[data-story]')?.dataset.story ?? null;
  list.addEventListener('pointerover', event => {
    if (event.pointerType === 'mouse') worldMap?.setHint(idAt(event.target));
  });
  list.addEventListener('pointerleave', () => worldMap?.setHint(null));
  list.addEventListener('focusin', event => worldMap?.setHint(idAt(event.target)));
  list.addEventListener('focusout', () => worldMap?.setHint(null));
}
