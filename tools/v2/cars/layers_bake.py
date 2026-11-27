# Coplanar layer cleanup baked into the converted GLBs (Nov 20). Same rule as the game's load-time pass
# (src/vehicles/glb/layers.js dedupeLayers), run offline so the game can skip it (manifest "layersBaked": 1):
# per slot, the hidden one of every pair of parallel, overlapping triangles whose planes are within 2.5 mm is deleted.
#   - same facing: the layer behind goes, decided per connected piece by an area vote (a chrome strip wins everywhere or
#     nowhere, no per-triangle saw-tooth where two decimated layers cross)
#   - back to back: the skin facing into the car goes (the double-sided slot materials draw the other one from both sides)
#   - only triangles whose center and three near-corner points are covered by kept partners go (no holes)
import math

import bmesh
import numpy as np

MAX_GAP = 0.0025
MIN_DOT = 0.985
CELL = 0.03
MAX_CELLS = 1200
CORNER = 0.85


def _cell(x, y, z):
    return (math.floor(x / CELL), math.floor(y / CELL), math.floor(z / CELL))


def _inside(P, u, p):
    """point p projected into triangle u's plane lies inside it (1 % tolerance)"""
    a = P[u, 0]
    v0 = P[u, 1] - a
    v1 = P[u, 2] - a
    v2 = p - a
    d00 = v0 @ v0
    d01 = v0 @ v1
    d11 = v1 @ v1
    d20 = v2 @ v0
    d21 = v2 @ v1
    den = d00 * d11 - d01 * d01
    if abs(den) < 1e-20:
        return False
    b = (d11 * d20 - d01 * d21) / den
    c = (d00 * d21 - d01 * d20) / den
    return b > -0.01 and c > -0.01 and b + c < 1.01


class _Tris:
    def __init__(self, faces):
        self.faces = faces
        n = len(faces)
        self.P = np.zeros((n, 3, 3))
        for i, f in enumerate(faces):
            for k, v in enumerate(f.verts[:3]):
                self.P[i, k] = v.co[:]
        e1 = self.P[:, 1] - self.P[:, 0]
        e2 = self.P[:, 2] - self.P[:, 0]
        cr = np.cross(e1, e2)
        L = np.linalg.norm(cr, axis=1)
        self.A = L / 2
        self.N = cr / np.maximum(L, 1e-12)[:, None]
        self.C = self.P.mean(axis=1)
        self.grid = {}
        lo = self.P.min(axis=1) - MAX_GAP
        hi = self.P.max(axis=1) + MAX_GAP
        for t in range(n):
            if self.A[t] < 1e-10:
                continue
            a = _cell(*lo[t])
            b = _cell(*hi[t])
            if (b[0] - a[0] + 1) * (b[1] - a[1] + 1) * (b[2] - a[2] + 1) > MAX_CELLS:
                continue
            for x in range(a[0], b[0] + 1):
                for y in range(a[1], b[1] + 1):
                    for z in range(a[2], b[2] + 1):
                        self.grid.setdefault((x, y, z), []).append(t)

    def partners(self, t):
        """[(u, dot, d)]: parallel triangles within MAX_GAP whose area contains t's center (d > 0: t in front of u)"""
        c = self.C[t]
        n = self.N[t]
        out = []
        for u in self.grid.get(_cell(*c), ()):
            if u == t:
                continue
            dot = float(n @ self.N[u])
            if abs(dot) < MIN_DOT:
                continue
            d = float((c - self.C[u]) @ self.N[u])
            if abs(d) > MAX_GAP or not _inside(self.P, u, c):
                continue
            out.append((u, dot, d))
        return out

    def covered(self, t, drop):
        c = self.C[t]
        for k in range(-1, 3):
            p = c if k < 0 else c + (self.P[t, k] - c) * CORNER
            ok = False
            for u in self.grid.get(_cell(*p), ()):
                if u == t or drop[u]:
                    continue
                if abs(float(self.N[t] @ self.N[u])) < MIN_DOT:
                    continue
                if abs(float((p - self.C[u]) @ self.N[u])) > MAX_GAP:
                    continue
                if _inside(self.P, u, p):
                    ok = True
                    break
            if not ok:
                return False
        return True


def _pieces(faces):
    """connected pieces (corners welded at 0.1 mm) -> piece id per face"""
    par = list(range(len(faces)))

    def root(i):
        while par[i] != i:
            par[i] = par[par[i]]
            i = par[i]
        return i

    owner = {}
    for i, f in enumerate(faces):
        for v in f.verts:
            key = (round(v.co[0] * 1e4), round(v.co[1] * 1e4), round(v.co[2] * 1e4))
            o = owner.setdefault(key, i)
            if o != i:
                par[root(i)] = root(o)
    return [root(i) for i in range(len(faces))]


def dedupe_slot(faces, center):
    """faces (triangles) of one slot -> the faces to delete"""
    if len(faces) < 4:
        return []
    T = _Tris(faces)
    piece = _pieces(faces)
    cache = {}
    vote = {}
    for t in range(len(faces)):
        pl = T.partners(t)
        if not pl:
            continue
        cache[t] = pl
        for u, dot, d in pl:
            if dot < 0 or piece[t] == piece[u]:
                continue
            a, b = piece[t], piece[u]
            key = (a, b) if a < b else (b, a)
            s = (1 if a < b else -1) * (1 if d > 0 else -1 if d < 0 else 0) * T.A[t]
            vote[key] = vote.get(key, 0.0) + s
    drop = np.zeros(len(faces), dtype=bool)
    ctr = np.array(center)
    for t, pl in cache.items():
        hidden = False
        for u, dot, d in pl:
            if drop[u]:
                continue
            if dot > 0:
                if piece[t] != piece[u]:
                    a, b = piece[t], piece[u]
                    v = vote.get((a, b) if a < b else (b, a), 0.0)
                    hidden = v < 0 if a < b else v > 0
                elif abs(d) < 5e-5:
                    hidden = t > u
                else:
                    hidden = d < 0
            else:
                out_t = float((T.C[t] - ctr) @ T.N[t])
                out_u = float((T.C[u] - ctr) @ T.N[u])
                hidden = out_t < out_u or (out_t == out_u and t > u)
            if hidden:
                break
        if hidden and T.covered(t, drop):
            drop[t] = True
    return [faces[i] for i in np.nonzero(drop)[0]]


def bake_layers(obj, log=print):
    """dedupe every non-paint slot (glass 1, trim 2, lamp 3, each textured slot 4+) of a body mesh in place.
    Only triangles take part (n-gons are never dropped). The faces are found on a bmesh copy and deleted in edit mode,
    so the transferred custom normals of the faces that stay are kept as they are."""
    import bpy

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    tri = [f for f in bm.faces if len(f.verts) == 3]
    body = [f for f in bm.faces if f.material_index in (0, 2)] or list(bm.faces)
    pts = np.array([v.co[:] for f in body for v in f.verts])
    center = (pts.min(axis=0) + pts.max(axis=0)) / 2
    slots = sorted({f.material_index for f in tri if f.material_index != 0})
    dead = set()
    for s in slots:
        dead.update(f.index for f in dedupe_slot([f for f in tri if f.material_index == s], center))
    bm.free()
    if dead:
        for p in obj.data.polygons:
            p.select = p.index in dead
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_mode(type='FACE')
        bpy.ops.object.mode_set(mode='OBJECT')
        for p in obj.data.polygons:
            p.select = p.index in dead
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.delete(type='FACE')
        bpy.ops.object.mode_set(mode='OBJECT')
    log('layers baked', obj.name, len(dead))
    return len(dead)
