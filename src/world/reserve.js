// World reservations (Nov 20): places that something placed by hand owns, so generated content stays off them.
// Pure module (no THREE), importable from the city builder. Published as game.reserve once reserve.v2.js runs.
// (game.world is the Rapier physics world, so the helper lives on game.reserve rather than game.world.reserve.)
//
//   reserved.add(rect, tag, mode = 'clear') -> id       rect = { x, z, r } (circle) or { x, z, hw, hd, ry } (oriented box,
//                                                       local +Z = (sin ry, cos ry), the convention of the map's models)
//   reserved.addBuilding(buildingId, tag, mode)        a map building by id (an interior's host building, a set piece's lot)
//   reserved.hit(rect, pad = 0) -> { tag, mode } | null    the first reservation the rect (expanded by pad) overlaps
//   reserved.hitBuilding(b, pad = 1) -> { tag, mode } | null   a map building record (rings[0] footprint, id)
//   reserved.remove(id), reserved.version (bumps on every change), reserved.stats() -> counts per tag
//   reserved.replaces(buildingId) -> true for a building added with mode 'replace': a set piece draws that building itself
//                                    (src/world/stripmall), so the city builder draws no procedural shell, shop front or
//                                    collider for it (src/world/miami/tilebuild.js buildBuilding)
// What a reservation does (src/world/miami/bldmodels.js): a library model whose footprint comes within 1 m of it is not
// drawn and gets no collider; the lot stays open ground, exactly as it looked while the library was not drawn at all
// (Nov 17-20), so sets tuned in that time keep their space. Procedural buildings are not touched. `mode` is kept on the
// record for readers that want finer rules ('clear' = the site brings everything; 'noLib' = host building of an interior).
// A reservation made after a model was placed hides it at once; its collider goes on the tile's next collider build, so
// systems with fixed sites register early (src/world/reserve.v2.js does the known ones at order 1).

const CELL = 64;
const grid = new Map();
const items = new Map();
const byBuilding = new Map();
let nextId = 1;
const key = (i, j) => i * 100003 + j;

function bounds(r, pad = 0) {
  if (r.r !== undefined)
    return [r.x - r.r - pad, r.z - r.r - pad, r.x + r.r + pad, r.z + r.r + pad];
  const c = Math.abs(Math.cos(r.ry || 0)),
    s = Math.abs(Math.sin(r.ry || 0)),
    ex = r.hw * c + r.hd * s + pad,
    ez = r.hw * s + r.hd * c + pad;
  return [r.x - ex, r.z - ez, r.x + ex, r.z + ez];
}
function corners(r, pad = 0) {
  const c = Math.cos(r.ry || 0),
    s = Math.sin(r.ry || 0),
    hw = r.hw + pad,
    hd = r.hd + pad;
  return [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ].map(([u, v]) => [r.x + u * c + v * s, r.z - u * s + v * c]);
}
// separating-axis test for two convex polygons (arrays of [x, z])
function polysOverlap(a, b) {
  for (const P of [a, b])
    for (let i = 0; i < P.length; i++) {
      const [x0, z0] = P[i],
        [x1, z1] = P[(i + 1) % P.length],
        nx = z1 - z0,
        nz = x0 - x1;
      let amin = Infinity,
        amax = -Infinity,
        bmin = Infinity,
        bmax = -Infinity;
      for (const [x, z] of a) {
        const d = x * nx + z * nz;
        amin = Math.min(amin, d);
        amax = Math.max(amax, d);
      }
      for (const [x, z] of b) {
        const d = x * nx + z * nz;
        bmin = Math.min(bmin, d);
        bmax = Math.max(bmax, d);
      }
      if (amax < bmin || bmax < amin) return false;
    }
  return true;
}
function circlePoly(c, P) {
  // inside, or within r of an edge
  let inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i],
      [xj, zj] = P[j];
    if (
      zi > c.z !== zj > c.z &&
      c.x < ((xj - xi) * (c.z - zi)) / (zj - zi) + xi
    )
      inside = !inside;
    const dx = xj - xi,
      dz = zj - zi,
      L2 = dx * dx + dz * dz || 1,
      t = Math.max(0, Math.min(1, ((c.x - xi) * dx + (c.z - zi) * dz) / L2)),
      ex = xi + dx * t - c.x,
      ez = zi + dz * t - c.z;
    if (ex * ex + ez * ez < c.r * c.r) return true;
  }
  return inside;
}
// a reservation (circle or box) against a polygon footprint
function hitsPoly(it, P) {
  if (it.rect.r !== undefined) return circlePoly(it.rect, P);
  return polysOverlap(corners(it.rect), P);
}

export const reserved = {
  version: 0,
  add(rect, tag, mode = 'clear') {
    const id = nextId++;
    const it = { id, rect: { ...rect }, tag: tag || 'unknown', mode };
    it.b = bounds(it.rect);
    items.set(id, it);
    for (
      let i = Math.floor(it.b[0] / CELL);
      i <= Math.floor(it.b[2] / CELL);
      i++
    )
      for (
        let j = Math.floor(it.b[1] / CELL);
        j <= Math.floor(it.b[3] / CELL);
        j++
      ) {
        const k = key(i, j);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(it);
      }
    this.version++;
    return id;
  },
  addBuilding(id, tag, mode = 'noLib') {
    byBuilding.set(id, { tag: tag || 'unknown', mode });
    this.version++;
  },
  remove(id) {
    const it = items.get(id);
    if (!it) return;
    items.delete(id);
    for (const list of grid.values()) {
      const i = list.indexOf(it);
      if (i >= 0) list.splice(i, 1);
    }
    this.version++;
  },
  // polygon footprint P (array of [x, z]), expanded by pad (approximately: the polygon's bounding test uses the pad, the
  // exact test runs against the reservation grown by pad)
  hitPoly(P, pad = 0) {
    let x0 = Infinity,
      z0 = Infinity,
      x1 = -Infinity,
      z1 = -Infinity;
    for (const [x, z] of P) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
    }
    x0 -= pad;
    z0 -= pad;
    x1 += pad;
    z1 += pad;
    const seen = new Set();
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++)
        for (const it of grid.get(key(i, j)) || []) {
          if (seen.has(it)) continue;
          seen.add(it);
          if (it.b[2] < x0 || it.b[0] > x1 || it.b[3] < z0 || it.b[1] > z1)
            continue;
          const grown =
            it.rect.r !== undefined
              ? { rect: { ...it.rect, r: it.rect.r + pad } }
              : {
                  rect: {
                    ...it.rect,
                    hw: it.rect.hw + pad,
                    hd: it.rect.hd + pad,
                  },
                };
          if (hitsPoly(grown, P)) return it;
        }
    return null;
  },
  hit(rect, pad = 0) {
    const P = rect.r !== undefined ? null : corners(rect);
    if (P) return this.hitPoly(P, pad);
    // circle query: as its bounding box polygon
    const r = rect.r + pad;
    return this.hitPoly(
      [
        [rect.x - r, rect.z - r],
        [rect.x + r, rect.z - r],
        [rect.x + r, rect.z + r],
        [rect.x - r, rect.z + r],
      ],
      0,
    );
  },
  replaces(id) {
    return byBuilding.get(id)?.mode === 'replace';
  },
  hitBuilding(b, pad = 1) {
    const own = byBuilding.get(b.id);
    if (own) return own;
    const ring = b.rings && b.rings[0];
    if (!ring || ring.length < 3) return null;
    return this.hitPoly(ring, pad);
  },
  stats() {
    const out = { items: items.size, buildings: byBuilding.size, byTag: {} };
    for (const it of items.values())
      out.byTag[it.tag] = (out.byTag[it.tag] || 0) + 1;
    for (const v of byBuilding.values())
      out.byTag[v.tag] = (out.byTag[v.tag] || 0) + 1;
    return out;
  },
  list: () =>
    [...items.values()].map((it) => ({
      ...it.rect,
      tag: it.tag,
      mode: it.mode,
    })),
};
