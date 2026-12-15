// The world map: land as rows, one highlighter stroke per story.
//
// The countries are projected once, on a map 1000 units wide. Every time the map changes size the rows are
// laid out again at the new width, so they stay one pixel thick and evenly spaced at any size, the way text
// reflows instead of being scaled.

import { createEqualEarth } from '../geo/projections.js';
import { polygonsOfPlace } from '../geo/world.js';
import { createSheet, crossingsOf, mergeRows, toPath } from './ruled.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const UNIT = 1000;
const NEAR = 28; // px: a tap this close to a marker counts as a tap on it

/**
 * @param {HTMLElement} root
 * @param {{ world: Map, stories: object[], href: (story: object) => string }} options
 */
export function createWorldMap(root, { world, stories, href }) {
  const projection = createEqualEarth({ width: UNIT });
  const ringsOf = polygons => polygons.flat().map(ring => projection.projectRing(ring));

  const countries = [...world.values()].map(country => ringsOf(country.polygons));
  const places = new Map(stories.map(story => [story.id, ringsOf(polygonsOfPlace(world, story))]));

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'lines');
  const land = svg.appendChild(document.createElementNS(SVG_NS, 'path'));
  land.setAttribute('class', 'lines__land');
  const focus = svg.appendChild(document.createElementNS(SVG_NS, 'path'));
  focus.setAttribute('class', 'lines__focus');

  const layer = document.createElement('div');
  layer.className = 'markers';
  const markers = stories.map(story => {
    const [x, y] = projection.project(story.at);
    const published = story.status === 'published';
    const node = document.createElement(published ? 'a' : 'span');
    node.className = `marker${published ? '' : ' marker--planned'}${x > UNIT * 0.78 ? ' marker--flip' : ''}`;
    node.style.left = `${((100 * x) / UNIT).toFixed(3)}%`;
    node.style.top = `${((100 * y) / projection.height).toFixed(3)}%`;
    if (published) {
      node.href = href(story);
      node.tabIndex = -1; // the list below is the keyboard's way in; the map would only repeat it
    }
    for (const part of ['stroke', 'dot', 'label']) {
      const child = node.appendChild(document.createElement('span'));
      child.className = `marker__${part}`;
      if (part === 'label') child.textContent = story.place;
    }
    layer.append(node);
    return { story, node, published, x: x / UNIT, y: y / projection.height };
  });

  root.replaceChildren(svg, layer);

  let sheet = null;
  let scale = 1;
  let currentId = null;

  // The country of the story being read: its own rows, in ink, over the grey land.
  const paintFocus = () => {
    const rings = places.get(currentId);
    focus.setAttribute('d', sheet && rings ? toPath(crossingsOf(rings, sheet, scale), sheet) : '');
  };

  const layout = width => {
    if (!width) return;
    const height = (width * projection.height) / UNIT;
    scale = width / UNIT;
    sheet = createSheet({ width, height, pitch: width < 480 ? 3 : 4 });
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    // All countries merged row by row: neighbours join into one run, so the land shows no borders.
    land.setAttribute('d', toPath(mergeRows(countries.map(rings => crossingsOf(rings, sheet, scale)), sheet), sheet));
    paintFocus();
  };

  new ResizeObserver(([entry]) => layout(entry.contentRect.width)).observe(root);

  // Markers are small and some sit close together; a tap near one is taken as a tap on the nearest.
  root.addEventListener('click', event => {
    if (event.target.closest('.marker')) return;
    const box = root.getBoundingClientRect();
    let nearest = null;
    let distance = NEAR;
    for (const marker of markers) {
      if (!marker.published) continue;
      const d = Math.hypot(event.clientX - box.left - marker.x * box.width, event.clientY - box.top - marker.y * box.height);
      if (d < distance) {
        nearest = marker;
        distance = d;
      }
    }
    if (nearest) location.assign(href(nearest.story));
  });

  return {
    /** The story being read: its marker gets a dot and a name, its country darkens. */
    setCurrent(story) {
      currentId = story?.id ?? null;
      for (const marker of markers) marker.node.classList.toggle('is-current', marker.story.id === currentId);
      paintFocus();
    },
    /** A story pointed at in the list: its place is named on the map. */
    setHint(id) {
      layer.classList.toggle('has-hint', Boolean(id));
      for (const marker of markers) marker.node.classList.toggle('is-hint', marker.story.id === id);
    },
  };
}
