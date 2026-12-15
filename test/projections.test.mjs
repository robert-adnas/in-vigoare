import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEqualEarth, createAzimuthal } from '../site/js/geo/projections.js';

const close = (actual, expected, tolerance, label) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label ?? 'value'}: expected ${expected} ± ${tolerance}, got ${actual}`);

test('Equal Earth: the central meridian is the middle of the map, and the frame is 84°N to 57°S', () => {
  const map = createEqualEarth({ width: 1000 });
  close(map.height, 434.764, 0.001, 'height');
  close(map.project([11, 0])[0], 500, 1e-9, 'x of the central meridian');
  close(map.project([11, 84])[1], 0, 1e-9, 'y of the top edge');
  close(map.project([11, -57])[1], map.height, 1e-9, 'y of the bottom edge');
});

test('Equal Earth: Beirut lands where the design put it', () => {
  const [x, y] = createEqualEarth({ width: 1000 }).project([35.5, 33.9]);
  close(x, 562.5, 0.1, 'x');
  close(y, 118.5, 0.1, 'y');
});

test('Equal Earth: east and west of the centre mirror each other', () => {
  const map = createEqualEarth({ width: 1000 });
  const [xEast, yEast] = map.project([71, 40]);
  const [xWest, yWest] = map.project([-49, 40]);
  close(xEast - 500, 500 - xWest, 1e-9, 'distance from the centre');
  close(yEast, yWest, 1e-9, 'y');
});

test('Equal Earth: a ring across the cut of the map stays in one piece', () => {
  const map = createEqualEarth({ width: 1000 }); // the cut is at 169°W
  const projected = map.projectRing(new Float32Array([-170, 60, -168, 60, -168, 62, -170, 62]));
  const xs = [projected[0], projected[2], projected[4], projected[6]];
  // Two degrees of longitude are a few pixels here; a torn ring would span almost the whole 1000px map.
  assert.ok(Math.max(...xs) - Math.min(...xs) < 30, `the ring is ${Math.max(...xs) - Math.min(...xs)}px wide`);
});

test('Azimuthal: the centre is the middle of the frame and distances are true near it', () => {
  const map = createAzimuthal({ center: [35, 33.5], widthKm: 1000, width: 500, height: 375 });
  const [x, y] = map.project([35, 33.5]);
  close(x, 250, 1e-9, 'x of the centre');
  close(y, 187.5, 1e-9, 'y of the centre');
  // One degree of latitude is about 111.2 km: half a pixel per kilometre here.
  close(y - map.project([35, 34.5])[1], 55.6, 0.1, 'one degree north, in pixels');
});

test('Azimuthal: a ring on the far side of the globe is dropped instead of flooding the map', () => {
  const map = createAzimuthal({ center: [18, 76], widthKm: 2600, width: 400, height: 300 });
  assert.equal(map.projectRing(new Float32Array([-170, -75, -160, -75, -160, -80, -170, -80])), null);
  assert.ok(map.projectRing(new Float32Array([10, 70, 20, 70, 20, 60, 10, 60])));
});
