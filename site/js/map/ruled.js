// The drawing engine: shapes become horizontal runs on evenly spaced rows, like text on ruled paper.
// A "sheet" fixes where the rows are; `crossingsOf` finds where each row enters and leaves a set of rings;
// `mergeRows` joins the runs of several countries; `toPath` writes them as SVG path data.
//
// Everything a map shows is built from these runs: the land (all countries merged, so no borders appear),
// a highlighted country, and, later, a lens (one merged path per colour).

/**
 * @param {{ width: number, height: number, pitch: number }} size  pixels; `pitch` is the distance between rows
 * Rows sit on half pixels, so a 1px line fills exactly one pixel row instead of smearing over two.
 */
export function createSheet({ width, height, pitch }) {
  const offset = Math.floor(pitch / 2) + 0.5;
  return { width, height, pitch, offset, rowCount: Math.max(0, Math.floor((height - offset) / pitch) + 1) };
}

/**
 * Where each row crosses the outline of a shape.
 * @param {Float32Array[]} rings  flat [x0, y0, x1, y1, …], implicitly closed; holes are just more rings (even-odd)
 * @param {number} scale          multiplies the ring coordinates (rings are kept in map units, the sheet is in pixels)
 * @returns {(number[] | undefined)[]} per row, the sorted x of every crossing: consecutive pairs are runs
 */
export function crossingsOf(rings, sheet, scale = 1) {
  const { pitch, offset, rowCount } = sheet;
  const rows = [];
  for (const ring of rings) {
    const n = ring.length;
    let ax = ring[n - 2] * scale, ay = ring[n - 1] * scale;
    for (let i = 0; i < n; i += 2) {
      const bx = ring[i] * scale, by = ring[i + 1] * scale;
      if (ay !== by) {
        // An edge owns the rows in [top, bottom): a row through a vertex is counted once, not twice.
        const top = ay < by ? ay : by, bottom = ay < by ? by : ay;
        const first = Math.max(0, Math.ceil((top - offset) / pitch));
        const last = Math.min(rowCount - 1, Math.ceil((bottom - offset) / pitch) - 1);
        for (let k = first; k <= last; k++) {
          const y = offset + k * pitch;
          (rows[k] ??= []).push(ax + ((y - ay) / (by - ay)) * (bx - ax));
        }
      }
      ax = bx;
      ay = by;
    }
  }
  for (const row of rows) if (row) row.sort((a, b) => a - b);
  return rows;
}

/**
 * Joins the runs of several shapes row by row. Runs that touch (neighbouring countries share their border)
 * become one, which is what keeps borders out of the land and seams out of a lens colour.
 */
export function mergeRows(shapes, sheet, { join = 0.25 } = {}) {
  const merged = [];
  for (let k = 0; k < sheet.rowCount; k++) {
    const runs = [];
    for (const rows of shapes) {
      const row = rows[k];
      if (row) for (let i = 0; i + 1 < row.length; i += 2) runs.push([row[i], row[i + 1]]);
    }
    if (!runs.length) continue;
    runs.sort((a, b) => a[0] - b[0]);
    const out = [runs[0][0], runs[0][1]];
    for (let i = 1; i < runs.length; i++) {
      if (runs[i][0] <= out[out.length - 1] + join) out[out.length - 1] = Math.max(out[out.length - 1], runs[i][1]);
      else out.push(runs[i][0], runs[i][1]);
    }
    merged[k] = out;
  }
  return merged;
}

/** SVG path data for a set of rows. Runs are clipped to the sheet; those shorter than `minRun` are dropped. */
export function toPath(rows, sheet, { minRun = 0.6 } = {}) {
  const { width, pitch, offset } = sheet;
  let d = '';
  for (let k = 0; k < rows.length; k++) {
    const row = rows[k];
    if (!row) continue;
    const y = offset + k * pitch;
    for (let i = 0; i + 1 < row.length; i += 2) {
      const a = Math.max(0, row[i]), b = Math.min(width, row[i + 1]);
      if (b - a >= minRun) d += `M${round(a)} ${y}H${round(b)}`;
    }
  }
  return d;
}

/** Outline of a set of rings as SVG path data (used to fill a highlighted place under its lines). */
export function toOutline(rings, scale = 1) {
  let d = '';
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i += 2) d += `${i ? 'L' : 'M'}${round(ring[i] * scale)} ${round(ring[i + 1] * scale)}`;
    d += 'Z';
  }
  return d;
}

const round = value => Math.round(value * 10) / 10;
