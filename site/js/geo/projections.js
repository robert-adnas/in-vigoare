// The two projections of the app, dependency-free and shared by the browser and the Node scripts.
//   Equal Earth                    the world map: equal-area, so countries keep their true relative size
//   Lambert azimuthal equal-area   regional locators: honest shapes anywhere, the poles included
// Rings come in as flat Float32Array [lon0, lat0, …] in degrees and go out as flat [x0, y0, …] in pixels.

const RAD = Math.PI / 180;
const EARTH_RADIUS_KM = 6371;

// Equal Earth, after Šavrič, Patterson and Jenny (2018).
const A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796;
const M = Math.sqrt(3) / 2;

function equalEarthRaw(lambda, phi) {
  const t = Math.asin(M * Math.sin(phi));
  const t2 = t * t, t6 = t2 * t2 * t2;
  return [
    (lambda * Math.cos(t)) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))),
    t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2)),
  ];
}

/**
 * The world between latTop and latBottom, centred on `meridian`, fitted to `width` pixels.
 * Centring on 11°E moves the cut of the map into the Bering Strait, so no continent is split.
 */
export function createEqualEarth({ width = 1000, meridian = 11, latTop = 84, latBottom = -57 } = {}) {
  const k = width / (2 * equalEarthRaw(Math.PI, 0)[0]);
  const yTop = equalEarthRaw(0, latTop * RAD)[1];
  const height = (yTop - equalEarthRaw(0, latBottom * RAD)[1]) * k;

  /** Degrees east of the central meridian, wrapped to [-180, 180). */
  const relative = lon => ((((lon - meridian + 180) % 360) + 360) % 360) - 180;
  const at = (lonRelative, lat) => {
    const [x, y] = equalEarthRaw(lonRelative * RAD, lat * RAD);
    return [width / 2 + x * k, (yTop - y) * k];
  };

  return {
    width,
    height,
    /** [lon, lat] → [x, y] */
    project: ([lon, lat]) => at(relative(lon), lat),
    /**
     * Projects a ring without tearing it: longitudes are followed continuously from the first point,
     * so a ring that straddles the cut runs off one side of the map instead of jumping to the other.
     */
    projectRing(ring) {
      const out = new Float32Array(ring.length);
      let lonRelative = relative(ring[0]), previous = ring[0];
      for (let i = 0; i < ring.length; i += 2) {
        let step = ring[i] - previous;
        if (step > 180) step -= 360; else if (step < -180) step += 360;
        lonRelative += step;
        previous = ring[i];
        const [x, y] = at(lonRelative, ring[i + 1]);
        out[i] = x;
        out[i + 1] = y;
      }
      return out;
    },
  };
}

/** A region `widthKm` wide around `center`, fitted to a width × height box. */
export function createAzimuthal({ center: [lon0, lat0], widthKm, width, height }) {
  const k = width / (widthKm / EARTH_RADIUS_KM); // pixels per radian at the centre
  const sin0 = Math.sin(lat0 * RAD), cos0 = Math.cos(lat0 * RAD);

  return {
    width,
    height,
    /** [lon, lat] → [x, y] */
    project([lon, lat]) {
      const dl = (lon - lon0) * RAD, sinP = Math.sin(lat * RAD), cosP = Math.cos(lat * RAD), cosL = Math.cos(dl);
      const s = k * Math.sqrt(2 / (1 + Math.max(sin0 * sinP + cos0 * cosP * cosL, -0.999)));
      return [width / 2 + s * cosP * Math.sin(dl), height / 2 - s * (cos0 * sinP - sin0 * cosP * cosL)];
    },
    /**
     * Null when the whole ring lies on the far hemisphere: an azimuthal map turns such a ring inside out
     * (it ends up wrapped around the frame), and filling it would flood the map.
     */
    projectRing(ring) {
      const out = new Float32Array(ring.length);
      let near = false;
      for (let i = 0; i < ring.length; i += 2) {
        const dl = (ring[i] - lon0) * RAD, phi = ring[i + 1] * RAD;
        const sinP = Math.sin(phi), cosP = Math.cos(phi), cosL = Math.cos(dl);
        const cosDistance = sin0 * sinP + cos0 * cosP * cosL;
        if (cosDistance > 0) near = true;
        const s = k * Math.sqrt(2 / (1 + Math.max(cosDistance, -0.999)));
        out[i] = width / 2 + s * cosP * Math.sin(dl);
        out[i + 1] = height / 2 - s * (cos0 * sinP - sin0 * cosP * cosL);
      }
      return near ? out : null;
    },
  };
}
