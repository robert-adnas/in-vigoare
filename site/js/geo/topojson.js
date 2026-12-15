// Minimal TopoJSON reader, shared by the browser and the Node scripts.
// Decodes a topology (quantized, delta-encoded arcs) into features whose rings are flat
// Float32Array [lon0, lat0, lon1, lat1, …] in degrees, without the repeated closing point.
// Covers what world-atlas ships (Polygon and MultiPolygon); nothing else.

export function readTopology(topology) {
  const quantized = Boolean(topology.transform);
  const [sx, sy] = topology.transform?.scale ?? [1, 1];
  const [tx, ty] = topology.transform?.translate ?? [0, 0];

  const arcs = topology.arcs.map(arc => {
    const points = new Float32Array(arc.length * 2);
    let x = 0, y = 0;
    for (let i = 0; i < arc.length; i++) {
      if (quantized) { x += arc[i][0]; y += arc[i][1]; } else { x = arc[i][0]; y = arc[i][1]; }
      points[2 * i] = x * sx + tx;
      points[2 * i + 1] = y * sy + ty;
    }
    return points;
  });

  // A ring is a chain of arcs; a negative index means "that arc, reversed" (~i).
  // Every arc ends on the point where the next one starts, so each contributes all but its last point.
  const ring = indexes => {
    let length = 0;
    for (const i of indexes) length += arcs[i < 0 ? ~i : i].length - 2;
    const out = new Float32Array(length);
    let o = 0;
    for (const i of indexes) {
      const arc = arcs[i < 0 ? ~i : i];
      const last = arc.length / 2 - 1;
      if (i < 0) for (let p = last; p > 0; p--) { out[o++] = arc[2 * p]; out[o++] = arc[2 * p + 1]; }
      else for (let p = 0; p < last; p++) { out[o++] = arc[2 * p]; out[o++] = arc[2 * p + 1]; }
    }
    return out;
  };

  const polygonsOf = geometry => {
    if (geometry.type === 'Polygon') return [geometry.arcs.map(ring)];
    if (geometry.type === 'MultiPolygon') return geometry.arcs.map(polygon => polygon.map(ring));
    return [];
  };

  /** Features of one named object: { id, properties, polygons }, each polygon being [exterior, ...holes]. */
  return objectName => {
    const object = topology.objects[objectName];
    if (!object) throw new Error(`No object "${objectName}" in the topology (it has: ${Object.keys(topology.objects).join(', ')})`);
    return object.geometries.map(g => ({ id: g.id ?? null, properties: g.properties ?? {}, polygons: polygonsOf(g) }));
  };
}
