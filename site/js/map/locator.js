// The small map of a story: the region around the place, the place itself under the highlighter,
// and the names of what surrounds it.

import { createAzimuthal } from '../geo/projections.js';
import { polygonsOfPlace } from '../geo/world.js';
import { createSheet, crossingsOf, mergeRows, toPath, toOutline } from './ruled.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const PITCH = 4;

/**
 * Draws into `root` and redraws when its width changes.
 * @returns {{ destroy(): void }} call `destroy` when the story leaves the page
 */
export function mountLocator(root, { world, story }) {
  const { center, widthKm, labels } = story.map;
  const place = new Set(polygonsOfPlace(world, story));

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'lines');
  const fill = svg.appendChild(document.createElementNS(SVG_NS, 'path'));
  fill.setAttribute('class', 'locator__place');
  const land = svg.appendChild(document.createElementNS(SVG_NS, 'path'));
  land.setAttribute('class', 'lines__land');

  const names = labels.map(label => {
    const node = document.createElement('span');
    node.className = [
      'locator__label',
      label.align !== 'center' && `locator__label--${label.align}`,
      label.name === story.place && 'locator__label--main',
    ].filter(Boolean).join(' ');
    node.textContent = label.name;
    return { node, at: label.at, align: label.align };
  });

  root.replaceChildren(svg, ...names.map(name => name.node));

  const layout = width => {
    if (!width) return;
    const height = (width * 3) / 4;
    const projection = createAzimuthal({ center, widthKm, width, height });
    const sheet = createSheet({ width, height, pitch: PITCH });

    const shapes = [];
    const placeRings = [];
    for (const country of world.values()) {
      const rings = [];
      for (const polygon of country.polygons) {
        const exterior = projection.projectRing(polygon[0]);
        if (!exterior || isOutside(exterior, width, height)) continue;
        const projected = [exterior, ...polygon.slice(1).map(hole => projection.projectRing(hole)).filter(Boolean)];
        rings.push(...projected);
        if (place.has(polygon)) placeRings.push(...projected);
      }
      if (rings.length) shapes.push(crossingsOf(rings, sheet));
    }

    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    fill.setAttribute('d', toOutline(placeRings));
    land.setAttribute('d', toPath(mergeRows(shapes, sheet), sheet));
    for (const { node, at, align } of names) {
      const [x, y] = projection.project(at);
      node.style.left = `${((100 * x) / width).toFixed(2)}%`;
      node.style.top = `${((100 * y) / height).toFixed(2)}%`;
      // A name whose middle sits on the highlighted place is written on the highlighter, like marked text.
      const middle = x + { left: 0.5, center: 0, right: -0.5 }[align] * node.offsetWidth;
      node.classList.toggle('locator__label--on-place', contains(placeRings, middle, y));
    }
  };

  const observer = new ResizeObserver(([entry]) => layout(entry.contentRect.width));
  observer.observe(root);
  return { destroy: () => observer.disconnect() };
}

/** True when the point lies inside the shape drawn by these rings (even-odd, so holes count as outside). */
function contains(rings, x, y) {
  let inside = false;
  for (const ring of rings) {
    let ax = ring[ring.length - 2], ay = ring[ring.length - 1];
    for (let i = 0; i < ring.length; i += 2) {
      const bx = ring[i], by = ring[i + 1];
      if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) inside = !inside;
      ax = bx;
      ay = by;
    }
  }
  return inside;
}

/** True when a projected ring lies wholly outside the frame. */
function isOutside(ring, width, height) {
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
  for (let i = 0; i < ring.length; i += 2) {
    if (ring[i] < xMin) xMin = ring[i];
    if (ring[i] > xMax) xMax = ring[i];
    if (ring[i + 1] < yMin) yMin = ring[i + 1];
    if (ring[i + 1] > yMax) yMax = ring[i + 1];
  }
  return xMax < 0 || xMin > width || yMax < 0 || yMin > height;
}
