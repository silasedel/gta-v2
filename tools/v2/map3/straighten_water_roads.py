#!/usr/bin/env python
"""Straighten roads over open water (Nov 22, user: "the Atlantic Ocean road is curvy, it should not be").

The map's roads are traced from a picture, so a 700 m causeway (County Road 833 in the Keys, edge 3081) zigzags 3-7 m
side to side every ~40 m. Real bridges and causeways (Seven Mile Bridge, the Overseas Highway) run in long straight lines
with gentle curves only near the islands. Every road that is mostly over water gets its centerline low-passed along its
length (Gaussian, sigma 45 m, odd reflection at both ends so the end points and their heading stay put): the wiggle goes,
km-scale bends stay. The vertex count and order do not change, so per-vertex heights (y) and everything keyed on them
(bridge profiles, deck arcs) still line up; vertices keep their arc-length fractions.

  straighten_water_roads.py features <features.json>      the map source (run.sh runs it after build_v3.py)
  straighten_water_roads.py graph <build dir> <features.json>   a published build in place: roadgraph.json edges, and each
                                                          region tile's edge list (rt) gains tiles the moved line now crosses
Prints one line per road it changed (id, name, length, water share, sign changes of the turn before / after, max shift).
"""
import json, math, os, sys
import numpy as np
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union
from scipy.ndimage import gaussian_filter1d

MIN_LEN = 100.0  # m
MIN_WATER = 0.55  # share of the length off land
SIGMA = 45.0  # m
SHIFT_OK = 6.0  # m: the most a vertex may move (wider smoothing would cut a real bend: a narrower one is tried)
STEP = 2.0  # resampling step, m


def land_union(features):
    return unary_union([Polygon(l['outer'], l.get('holes') or []).buffer(0) for l in features['land']])


def sign_changes(p):
    h = [math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0]) for i in range(len(p) - 1)]
    n = 0
    prev = 0
    for i in range(len(h) - 1):
        d = (h[i + 1] - h[i] + math.pi) % (2 * math.pi) - math.pi
        if abs(d) > 0.02:
            s = 1 if d > 0 else -1
            if prev and s != prev:
                n += 1
            prev = s
    return n


def smooth(pts, sigma=SIGMA):
    """pts [(x, z)] -> new [(x, z)], same count, ends fixed."""
    P = np.asarray(pts, float)
    seg = np.hypot(*np.diff(P, axis=0).T)
    cum = np.concatenate([[0.0], np.cumsum(seg)])
    L = cum[-1]
    n = max(int(L / STEP), 8)
    s = np.linspace(0, L, n + 1)
    R = np.stack([np.interp(s, cum, P[:, 0]), np.interp(s, cum, P[:, 1])], axis=1)
    sig = min(sigma, L / 5) / (L / n)
    pad = int(sig * 4) + 2
    pad = min(pad, n)
    # odd reflection about each end point: keeps the end point and its heading
    head = 2 * R[0] - R[1 : pad + 1][::-1]
    tail = 2 * R[-1] - R[-pad - 1 : -1][::-1]
    E = np.concatenate([head, R, tail])
    S = np.stack([gaussian_filter1d(E[:, 0], sig, mode='nearest'), gaussian_filter1d(E[:, 1], sig, mode='nearest')], axis=1)
    S = S[pad : pad + n + 1]
    # pin the ends exactly (the reflection leaves them within mm), spread the correction linearly
    d0 = R[0] - S[0]
    d1 = R[-1] - S[-1]
    t = (s / L)[:, None]
    S = S + d0 * (1 - t) + d1 * t
    # back to the original vertices, at their arc-length fractions of the new line
    sseg = np.hypot(*np.diff(S, axis=0).T)
    scum = np.concatenate([[0.0], np.cumsum(sseg)])
    f = cum / L * scum[-1]
    out = np.stack([np.interp(f, scum, S[:, 0]), np.interp(f, scum, S[:, 1])], axis=1)
    out[0] = P[0]
    out[-1] = P[-1]
    shift = float(np.max(np.hypot(*(out - P).T)))
    return [(float(x), float(z)) for x, z in out], shift


def straighten(pts):
    """The widest smoothing that moves the line at most SHIFT_OK m and leaves no zigzag; None when the road is already
    clean (fewer than 2 turn sign changes) or no width works. -> (new pts, shift, sigma)"""
    if sign_changes(pts) < 2:
        return None
    for sg in (SIGMA, 30.0, 20.0, 15.0):
        new, shift = smooth(pts, sg)
        if shift <= SHIFT_OK and sign_changes(new) <= 1:
            return new, shift, sg
    return None


def candidate(pts, land):
    if len(pts) < 4:
        return False
    ls = LineString(pts)
    if ls.length < MIN_LEN:
        return False
    return ls.difference(land).length / ls.length >= MIN_WATER


def do_features(path):
    F = json.load(open(path))
    land = land_union(F)
    n = 0
    for r in F['roads']:
        p = r['pts']
        if not candidate(p, land):
            continue
        res = straighten(p)
        if not res:
            continue
        new, shift, sg = res
        before = sign_changes(p)
        after = sign_changes(new)
        r['pts'] = [[round(x, 2), round(z, 2)] for x, z in new]
        n += 1
        print('ROAD', r['id'], r.get('name'), 'len', round(LineString(p).length), 'wig', before, '->', after, 'shift', round(shift, 1), 'sigma', sg)
    json.dump(F, open(path, 'w'), separators=(',', ':'))
    print('roads straightened', n)


def do_graph(bdir, fpath):
    land = land_union(json.load(open(fpath)))
    gp = os.path.join(bdir, 'roadgraph.json')
    G = json.load(open(gp))
    q = G['q']
    names = G['names']
    man = json.load(open(os.path.join(bdir, 'manifest.json')))
    ts = man['tileSize']
    rt_n = man['regionTiles']
    moved = {}
    for i, e in enumerate(G['edges']):
        p = e['p']
        pts = [(p[j] / q, p[j + 1] / q) for j in range(0, len(p), 2)]
        if not candidate(pts, land):
            continue
        nm = names[e['n']] if e.get('n') is not None else ''
        res = straighten(pts)
        if not res:
            continue
        new, shift, sg = res
        flat = []
        for x, z in new:
            flat += [int(round(x * q)), int(round(z * q))]
        flat[0:2] = p[0:2]
        flat[-2:] = p[-2:]
        e['p'] = flat
        moved[i] = (new, e.get('w', 8.0))
        print('EDGE', i, nm, 'len', round(LineString(pts).length), 'wig', sign_changes(pts), '->', sign_changes(new), 'shift', round(shift, 1), 'sigma', sg)
    json.dump(G, open(gp, 'w'), separators=(',', ':'))
    # region tiles: the edge list of every tile the moved line (with its half width) crosses
    added = 0
    missing = []
    regions = {}
    for i, (new, w) in moved.items():
        geo = LineString(new).buffer(w / 2 + 1.0)
        x0, z0, x1, z1 = geo.bounds
        for ti in range(math.floor(x0 / ts), math.floor(x1 / ts) + 1):
            for tj in range(math.floor(z0 / ts), math.floor(z1 / ts) + 1):
                if not geo.intersects(box(ti * ts, tj * ts, (ti + 1) * ts, (tj + 1) * ts)):
                    continue
                rk = f'{math.floor(ti / rt_n)}_{math.floor(tj / rt_n)}'
                if rk not in regions:
                    rp = os.path.join(bdir, 'regions', rk + '.json')
                    regions[rk] = (rp, json.load(open(rp)) if os.path.exists(rp) else None)
                R = regions[rk][1]
                T = R and R['tiles'].get(f'{ti}_{tj}')
                if not T:
                    missing.append((i, ti, tj))
                    continue
                rt = T.setdefault('rt', [])
                if i not in rt:
                    rt.append(i)
                    added += 1
                    regions[rk] = (regions[rk][0], R, True)
    for rk, v in regions.items():
        if len(v) == 3:
            json.dump(v[1], open(v[0], 'w'), separators=(',', ':'))
    print('edges straightened', len(moved), 'tile refs added', added, 'tiles missing', missing)


if __name__ == '__main__':
    if sys.argv[1] == 'features':
        do_features(sys.argv[2])
    else:
        do_graph(sys.argv[2], sys.argv[3])
