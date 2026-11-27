"""Pick one standalone building per hospital / police site from the map build and write
src/gameplay/police/civicSites.js (the lots that police/civic.js turns into a hospital or a station).

  python3 tools/v2/police/civic_sites.py [build_dir]

A good lot: a rectangular map building (4 corners) of 500-3000 m2 footprint, 8-40 m tall, no other building within
6 m, one long side facing a road whose edge is 5-28 m away (room for the entrance, the ambulance bay or the steps), on
land, within 600 m of the site's center. The nearest good lot wins. The sites are read from respawn.js
(HOSPITAL_SITES) and stations.js (STATION_SITES), so the table follows them.
"""
import glob
import json
import math
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
B = sys.argv[1] if len(sys.argv) > 1 else sorted(glob.glob(os.path.join(ROOT, 'public/assets/miami/b2026*')))[-1]


def sites_from(path, const):
    src = open(os.path.join(ROOT, path)).read()
    block = src[src.index(const):]
    block = block[: block.index('];')]
    out = []
    for m in re.finditer(r"name: '([^']+)'[^}]*?x: (-?\d+), z: (-?\d+)", block):
        out.append({'name': m.group(1), 'x': float(m.group(2)), 'z': float(m.group(3))})
    return out


hospitals = sites_from('src/gameplay/police/respawn.js', 'HOSPITAL_SITES')
stations = sites_from('src/gameplay/police/stations.js', 'STATION_SITES')

# ---- buildings (world meters) in a coarse grid
buildings = []
for f in glob.glob(os.path.join(B, 'regions', '*.json')):
    d = json.load(open(f))
    for tile in d['tiles'].values():
        x0, z0 = tile['x0'], tile['z0']
        for b in tile.get('b', []):
            p = b['p']
            pts = [(p[i] / 10.0, p[i + 1] / 10.0) for i in range(0, len(p), 2)]  # world decimeters
            buildings.append({'id': b['id'], 'pts': pts, 'h': b.get('h', 10), 'u': b.get('u'), 'syn': b.get('syn')})
CELL = 50
grid = {}
for i, b in enumerate(buildings):
    xs = [q[0] for q in b['pts']]
    zs = [q[1] for q in b['pts']]
    b['box'] = (min(xs), min(zs), max(xs), max(zs))
    for gx in range(int(math.floor(b['box'][0] / CELL)), int(math.floor(b['box'][2] / CELL)) + 1):
        for gz in range(int(math.floor(b['box'][1] / CELL)), int(math.floor(b['box'][3] / CELL)) + 1):
            grid.setdefault((gx, gz), []).append(i)

# ---- road segments (world meters)
rg = json.load(open(os.path.join(B, 'roadgraph.json')))
q = rg['q']
segs = []
for e in rg['edges']:
    p = e['p']
    pts = [(p[i] / q, p[i + 1] / q) for i in range(0, len(p), 2)]
    for a, c in zip(pts, pts[1:]):
        segs.append((a, c, e.get('w', 8)))
SG = {}
for k, (a, c, w) in enumerate(segs):
    for gx in range(int(math.floor(min(a[0], c[0]) / CELL)), int(math.floor(max(a[0], c[0]) / CELL)) + 1):
        for gz in range(int(math.floor(min(a[1], c[1]) / CELL)), int(math.floor(max(a[1], c[1]) / CELL)) + 1):
            SG.setdefault((gx, gz), []).append(k)


def seg_dist(px, pz, a, c):
    ax, az = a
    bx, bz = c
    dx, dz = bx - ax, bz - az
    L = dx * dx + dz * dz or 1e-9
    t = max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / L))
    return math.hypot(px - ax - t * dx, pz - az - t * dz)


def road_edge_dist(px, pz):
    """distance from a point to the nearest road's edge (center distance minus half width)"""
    best = 1e9
    gx, gz = int(math.floor(px / CELL)), int(math.floor(pz / CELL))
    for i in range(gx - 1, gx + 2):
        for j in range(gz - 1, gz + 2):
            for k in SG.get((i, j), []):
                a, c, w = segs[k]
                best = min(best, seg_dist(px, pz, a, c) - w / 2)
    return best


def rect_of(pts):
    """an oriented rectangle from 4 corners: center, half sizes along its two edge directions, yaw of the first"""
    if len(pts) != 4:
        return None
    (ax, az), (bx, bz), (cx, cz), (dx, dz) = pts
    e1 = (bx - ax, bz - az)
    e2 = (dx - ax, dz - az)
    l1, l2 = math.hypot(*e1), math.hypot(*e2)
    if l1 < 1 or l2 < 1:
        return None
    # near-rectangular: the corner is close to 90 degrees and the opposite sides match
    cos = abs((e1[0] * e2[0] + e1[1] * e2[1]) / (l1 * l2))
    if cos > 0.12 or abs(math.hypot(cx - dx, cz - dz) - l1) > 0.15 * l1:
        return None
    return {
        'x': (ax + cx) / 2,
        'z': (az + cz) / 2,
        'ux': (e1[0] / l1, e1[1] / l1),
        'uz': (e2[0] / l2, e2[1] / l2),
        'hw': l1 / 2,
        'hd': l2 / 2,
    }


def gap_ok(i, b, pad=6):
    x0, z0, x1, z1 = b['box']
    for gx in range(int(math.floor((x0 - pad) / CELL)), int(math.floor((x1 + pad) / CELL)) + 1):
        for gz in range(int(math.floor((z0 - pad) / CELL)), int(math.floor((z1 + pad) / CELL)) + 1):
            for j in grid.get((gx, gz), []):
                if j == i:
                    continue
                o = buildings[j]['box']
                if o[0] < x1 + pad and o[2] > x0 - pad and o[1] < z1 + pad and o[3] > z0 - pad:
                    return False
    return True


SIZE = {'hospital': (17.0, 11.5), 'police': (20.0, 10.0)}  # police: the station plus its fenced lot
TAKEN = []  # lots already given out (x, z, radius): hospitals and stations never share ground  # half front, half depth of the building we put there


def point_in_poly(x, z, pts):
    inside = False
    j = len(pts) - 1
    for i in range(len(pts)):
        xi, zi = pts[i]
        xj, zj = pts[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / ((zj - zi) or 1e-9) + xi:
            inside = not inside
        j = i
    return inside


def overlaps_building(cx, cz, ux, uz, hw, hd, skip, pad=3.0):
    """does the oriented rect (center, unit axes, half sizes) come within pad of any map building except skip:
    the building's corners inside the rect, or the rect's sample points (every 2 m) inside the building"""
    R = math.hypot(hw, hd) + pad
    near = []
    for gx in range(int(math.floor((cx - R) / CELL)), int(math.floor((cx + R) / CELL)) + 1):
        for gz in range(int(math.floor((cz - R) / CELL)), int(math.floor((cz + R) / CELL)) + 1):
            for j in grid.get((gx, gz), []):
                if j != skip and j not in near:
                    near.append(j)
    if not near:
        return False
    for j in near:
        for (px, pz) in buildings[j]['pts']:
            lx = (px - cx) * ux[0] + (pz - cz) * ux[1]
            lz = (px - cx) * uz[0] + (pz - cz) * uz[1]
            if abs(lx) < hw + pad and abs(lz) < hd + pad:
                return True
    H, D = hw + pad, hd + pad
    nu, nv = int(H // 2) + 1, int(D // 2) + 1
    for a in range(-nu, nu + 1):
        for b in range(-nv, nv + 1):
            u = max(-H, min(H, a * 2.0))
            v = max(-D, min(D, b * 2.0))
            x = cx + ux[0] * u + uz[0] * v
            z = cz + ux[1] * u + uz[1] * v
            for j in near:
                bx = buildings[j]['box']
                if bx[0] <= x <= bx[2] and bx[1] <= z <= bx[3] and point_in_poly(x, z, buildings[j]['pts']):
                    return True
    return False


def clear_of_roads(cx, cz, ux, uz, hw, hd):
    for a in (-1, -0.5, 0, 0.5, 1):
        for b in (-1, -0.5, 0, 0.5, 1):
            px = cx + ux[0] * hw * a + uz[0] * hd * b
            pz = cz + ux[1] * hw * a + uz[1] * hd * b
            if road_edge_dist(px, pz) < 2.0:
                return False
    return True


def nearest_seg(px, pz):
    best = None
    gx, gz = int(math.floor(px / CELL)), int(math.floor(pz / CELL))
    for i in range(gx - 1, gx + 2):
        for j in range(gz - 1, gz + 2):
            for k in SG.get((i, j), []):
                a, c, w = segs[k]
                d = seg_dist(px, pz, a, c) - w / 2
                if best is None or d < best[0]:
                    best = (d, a, c, w)
    return best


def lot_at(cx, cz, kind, skip):
    """our building centered near (cx, cz), turned square to the nearest road, front on it: a lot record or None"""
    hw, hd = SIZE[kind]
    ns = nearest_seg(cx, cz)
    if not ns:
        return None
    _, a, c, w = ns
    tx, tz = c[0] - a[0], c[1] - a[1]
    tl = math.hypot(tx, tz) or 1
    tx, tz = tx / tl, tz / tl
    # out = from the building toward the road
    L = (tx * tx + tz * tz) or 1
    t = ((cx - a[0]) * tx + (cz - a[1]) * tz)
    fx, fz = a[0] + tx * t, a[1] + tz * t
    ox, oz = fx - cx, fz - cz
    ol = math.hypot(ox, oz)
    if ol < 1:
        return None
    ox, oz = ox / ol, oz / ol
    yard = ol - w / 2 - hd
    if not (6 <= yard <= 26):
        # slide the building so the front yard is ~10 m
        shift = yard - 10
        cx, cz = cx + ox * shift, cz + oz * shift
        yard = 10
    ux, uz = (tx, tz), (ox, oz)
    if any(math.hypot(cx - x, cz - z) < r + math.hypot(hw, hd) + 4 for (x, z, r) in TAKEN):
        return None
    if not clear_of_roads(cx, cz, ux, uz, hw, hd):
        return None
    if overlaps_building(cx, cz, ux, uz, hw, hd, skip):
        return None
    # a front walk / bay between the front and the road must be free too
    if overlaps_building(cx + ox * (hd + yard / 2), cz + oz * (hd + yard / 2), ux, uz, hw, yard / 2 - 0.5, skip, 1.0):
        return None
    # somewhere people live (land): a map building within 80 m
    near = False
    for gx in range(int(math.floor((cx - 80) / CELL)), int(math.floor((cx + 80) / CELL)) + 1):
        for gz in range(int(math.floor((cz - 80) / CELL)), int(math.floor((cz + 80) / CELL)) + 1):
            if grid.get((gx, gz)):
                near = True
    if not near:
        return None
    return {
        'x': round(cx, 2),
        'z': round(cz, 2),
        'heading': round(math.atan2(ox, oz), 4),
        'halfFront': hw,
        'halfDepth': hd,
        'yard': round(yard, 1),
    }


def candidates(site, used, kind, R=700):
    out = []
    # 1) replace a standalone map building that fits inside our footprint (its model / box is covered by ours)
    gx, gz = int(math.floor(site['x'] / CELL)), int(math.floor(site['z'] / CELL))
    n = int(R / CELL) + 1
    hw, hd = SIZE[kind]
    seen = set()
    for i in range(gx - n, gx + n + 1):
        for j in range(gz - n, gz + n + 1):
            for k in grid.get((i, j), []):
                if k in seen or k in used:
                    continue
                seen.add(k)
                b = buildings[k]
                x0, z0, x1, z1 = b['box']
                # houses are drawn by the house generator (src/world/setpieces/houses), which no reservation stops
                if max(x1 - x0, z1 - z0) > 2 * min(hw, hd) + 6 or b['h'] > 40 or b.get('u') == 'house':
                    continue
                cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
                d = math.hypot(cx - site['x'], cz - site['z'])
                if d > R:
                    continue
                lot = lot_at(cx, cz, kind, k)
                if lot:
                    # the old building must sit inside ours
                    if all(
                        abs((px - lot['x']) * math.cos(lot['heading']) - (pz - lot['z']) * math.sin(lot['heading'])) < hw - 0.6
                        and abs((px - lot['x']) * math.sin(lot['heading']) + (pz - lot['z']) * math.cos(lot['heading'])) < hd - 0.6
                        for (px, pz) in b['pts']
                    ):
                        lot['id'] = b['id']
                        lot['dist'] = round(d)
                        out.append((d, lot))
    # 2) an empty lot on a 12 m grid
    step = 12
    for a in range(-int(R / step), int(R / step) + 1):
        for c in range(-int(R / step), int(R / step) + 1):
            cx, cz = site['x'] + a * step, site['z'] + c * step
            d = math.hypot(cx - site['x'], cz - site['z'])
            if d > R:
                continue
            if len(out) >= 12 and d + 250 > out[11][0]:
                continue
            lot = lot_at(cx, cz, kind, -1)
            if lot:
                lot['id'] = None
                lot['dist'] = round(d)
                out.append((d + 250, lot))  # an empty lot after the buildings to take (synthetic shops fill empty lots at run time)
        out.sort(key=lambda t: t[0])
    out.sort(key=lambda t: t[0])
    return out


used = set()
result = {'hospital': {}, 'police': {}}
for kind, sites in (('hospital', hospitals), ('police', stations)):
    for s in sites:
        c = candidates(s, used, kind) or candidates(s, used, kind, 1500)
        if not c:
            print('no lot for', kind, s['name'])
            continue
        # the best lot and up to five more, at least 30 m apart: the game takes the first that still holds at run time
        picks = []
        for _, lot in c:
            if lot['dist'] > 900:
                break
            if any(math.hypot(lot['x'] - q['x'], lot['z'] - q['z']) < 30 for q in picks):
                continue
            if any(math.hypot(lot['x'] - x, lot['z'] - z) < r + math.hypot(lot['halfFront'], lot['halfDepth']) + 4 for (x, z, r) in TAKEN):
                continue
            picks.append(lot)
            if len(picks) >= 6:
                break
        if not picks:
            print('too far, left to the run-time search:', kind, s['name'])
            continue
        lot = picks[0]
        TAKEN.append((lot['x'], lot['z'], math.hypot(lot['halfFront'], lot['halfDepth'])))
        if lot.get('id') is not None:
            used.add(next(i for i, b in enumerate(buildings) if b['id'] == lot['id']))
        result[kind][s['name']] = picks
        print(kind, s['name'], len(picks), lot)

hdr = (
    '// Generated by tools/v2/police/civic_sites.py from the map build ' + os.path.basename(B.rstrip('/')) + '.\n'
    '// Up to six lots per hospital / police site, best first (police/civic.js takes the first that still holds): the lot it turns into the hospital or the\n'
    '// station (center, the front\'s heading out, half the front width, half the depth, the map height, the yard to the\n'
    '// road edge). Re-run the tool after a map rebuild.\n'
)
js = hdr + 'export const CIVIC_LOTS = ' + json.dumps(result, indent=2) + ';\n'
open(os.path.join(ROOT, 'src/gameplay/police/civicSites.js'), 'w').write(js)
print('hospital lots', len(result['hospital']), 'of', len(hospitals), ' police lots', len(result['police']), 'of', len(stations))
