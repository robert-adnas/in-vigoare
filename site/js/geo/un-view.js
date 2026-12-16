// The United Nations' view of three borders that Natural Earth draws by control on the ground.
//
// Natural Earth puts Crimea in Russia, the Golan Heights in Israel and the Moroccan-held part of Western Sahara in
// Morocco. The UN counts Crimea as Ukraine, the Golan as Syria (occupied by Israel) and all of Western Sahara as
// one territory. Everything else is left as Natural Earth has it; the README lists what that means.
//
// The cuts below are straight lines from coordinates, so they are exact in the first case and a few kilometres off
// in the other two. That is invisible at map scale and would show only in a very close locator.

/** Keeps the part of a ring on one side of a vertical or horizontal line (Sutherland-Hodgman on a flat [x, y, ...] ring). */
function clip(ring, axis, limit, keepAbove) {
  const out = [];
  const n = ring.length / 2;
  const value = i => ring[2 * i + axis];
  const inside = v => (keepAbove ? v >= limit : v < limit);
  for (let i = 0; i < n; i++) {
    const j = (i + n - 1) % n; // the previous point
    const [vi, vj] = [value(i), value(j)];
    if (inside(vi) !== inside(vj)) {
      const t = (limit - vj) / (vi - vj);
      out.push(ring[2 * j] + t * (ring[2 * i] - ring[2 * j]), ring[2 * j + 1] + t * (ring[2 * i + 1] - ring[2 * j + 1]));
    }
    if (inside(vi)) out.push(ring[2 * i], ring[2 * i + 1]);
  }
  return out.length >= 6 ? Float32Array.from(out) : null;
}

const polygonOf = ring => (ring ? [ring] : []);
const bounds = ring => {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < ring.length; i += 2) {
    x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]);
    y0 = Math.min(y0, ring[i + 1]); y1 = Math.max(y1, ring[i + 1]);
  }
  return [x0, y0, x1, y1];
};

// Crimea is a ring of its own in Russia's shape: it moves to Ukraine whole.
const CRIMEA = [32.4, 44.3, 36.7, 46.3]; // [lonMin, latMin, lonMax, latMax]

// The Golan Heights: Israel's ring east of the Jordan and north of the Yarmouk. The box is wider than Israel on
// the east and north on purpose, so only the west and south cuts matter.
const GOLAN_WEST = 35.655;
const GOLAN_SOUTH = 32.675;

// Western Sahara: everything south of 27°40′N, the northern border of the territory, that Natural Earth gave to Morocco.
const WESTERN_SAHARA_NORTH = 27.667;

/** Applies the UN view to a world built by buildWorld(). Changes the world in place. */
export function applyUnView(world) {
  const get = key => {
    const country = world.get(key);
    if (!country) throw new Error(`un-view: "${key}" is not in the world`);
    return country;
  };

  const [russia, ukraine, israel, syria, morocco, sahara] = ['643', '804', '376', '760', '504', '732'].map(get);

  const inCrimea = ([ring]) => {
    const [x0, y0, x1, y1] = bounds(ring);
    return x0 >= CRIMEA[0] && y0 >= CRIMEA[1] && x1 <= CRIMEA[2] && y1 <= CRIMEA[3];
  };
  const crimea = russia.polygons.filter(inCrimea);
  if (crimea.length !== 1) throw new Error(`un-view: expected one ring for Crimea in Russia, found ${crimea.length}`);
  russia.polygons = russia.polygons.filter(polygon => !inCrimea(polygon));
  ukraine.polygons = ukraine.polygons.concat(crimea);

  const [ring] = israel.polygons[0];
  const east = clip(ring, 0, GOLAN_WEST, true);
  const golan = east && clip(east, 1, GOLAN_SOUTH, true);
  const west = clip(ring, 0, GOLAN_WEST, false);
  const south = east && clip(east, 1, GOLAN_SOUTH, false);
  if (!golan) throw new Error('un-view: no Golan found in Israel');
  israel.polygons = [...polygonOf(west), ...polygonOf(south)].map(piece => [piece]);
  syria.polygons = syria.polygons.concat([[golan]]);

  const next = [];
  for (const polygon of morocco.polygons) {
    const [exterior] = polygon;
    const southPart = clip(exterior, 1, WESTERN_SAHARA_NORTH, false);
    const northPart = clip(exterior, 1, WESTERN_SAHARA_NORTH, true);
    if (northPart) next.push([northPart]);
    if (southPart) sahara.polygons = sahara.polygons.concat([[southPart]]);
  }
  morocco.polygons = next;
  return world;
}
