# Remove stray light-gray protrusions (AI earpiece cords / rods) from a fused Tripo person mesh, close the holes with
# curvature-following patches, and export the cleaned FBX (mesh + UVs) for the people pipeline.
# The specs used for p204 / p205 / p207 (Nov 20) are in tools/v2/metro/guards_clean.json.
#   blender -b --factory-startup -P tools/v2/metro/clean_guard.py -- <in.fbx> <out.fbx> '<json spec>'
# spec: {"cuts": [{"box": [x0,y0,z0,x1,y1,z1], "vmin": 0.42, "vflood": 0.30, "sat": 0.10, "grow": 2} | {"box", "plane": z}],
#        "fit": 1 (patch follows a quadric fit of the surface around the hole), "recolor": [{"box", "v", "sat", "dark",
#        "colored"}] (leftover gray faces take the UV of the nearest dark / colored face)}
#   coordinates in the imported model frame: Z up, front -Y, ~0.98 tall. Color cut: gray seed faces (value > vmin,
#   saturation < sat) in the box, flooded through gray-ish faces (> vflood), grown by `grow` rings. Plane cut: the box
#   is bisected at z = plane and every piece above it that holds a gray seed is removed (clean ring for a cap).
import bpy, bmesh, sys, json, math
import numpy as np
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]
SRC, DST, SPEC = a[0], a[1], json.loads(a[2])
log = lambda *x: print('[clean]', *x, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=SRC)
ob = [o for o in bpy.data.objects if o.type == 'MESH'][0]
for o in list(bpy.data.objects):
    if o is not ob: bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
img = None
for n in ob.active_material.node_tree.nodes:
    if n.type == 'TEX_IMAGE' and n.image and 'basecolor' in n.image.name.lower(): img = n.image
if img is None:
    for n in ob.active_material.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image and 'color' in n.image.name.lower(): img = n.image
W, H = img.size
px = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)[:, :, :3]

bm = bmesh.new(); bm.from_mesh(ob.data)
bm.faces.ensure_lookup_table(); bm.verts.ensure_lookup_table()
uvl = bm.loops.layers.uv.active
f0 = len(bm.faces)

def fcol(f):
    u = sum(l[uvl].uv.x for l in f.loops) / len(f.loops); v = sum(l[uvl].uv.y for l in f.loops) / len(f.loops)
    return px[min(H - 1, max(0, int(v * H))), min(W - 1, max(0, int(u * W)))]
def inbox(f, b):
    c = f.calc_center_median()
    return b[0] <= c.x <= b[3] and b[1] <= c.y <= b[4] and b[2] <= c.z <= b[5]

kill = set()
for cut in SPEC['cuts']:
    b = cut['box']; vmin = cut.get('vmin', 0.42); vfl = cut.get('vflood', 0.30); sat = cut.get('sat', 0.10)
    def grayish(f, lo):
        c = fcol(f); return c.max() > lo and (c.max() - c.min()) < sat
    if 'plane' in cut:
        # clean cut: bisect the box region at z = plane, then take the whole above-plane piece(s) holding gray seed faces
        zc = cut['plane']
        reg = [f for f in bm.faces if inbox(f, [b[0] - 0.01, b[1] - 0.01, zc - 0.01, b[3] + 0.01, b[4] + 0.01, b[5]])]
        geom = list(set([e for f in reg for e in f.edges] + [v for f in reg for v in f.verts])) + reg
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, zc), plane_no=(0, 0, 1))
        bm.faces.ensure_lookup_table(); bm.verts.ensure_lookup_table()
        up = set(f.index for f in bm.faces if inbox(f, b) and f.calc_center_median().z > zc)
        seed = [bm.faces[i] for i in up if grayish(bm.faces[i], vmin)]
        sel = set(f.index for f in seed); st = list(seed)
        while st:
            f = st.pop()
            for e in f.edges:
                for g in e.link_faces:
                    if g.index in up and g.index not in sel and (not cut.get('colorFlood') or grayish(g, vfl)): sel.add(g.index); st.append(g)
        if cut.get('colorFlood'):
            for _ in range(3):   # dark crease texels on the rod
                add = [i for i in up if i not in sel and sum(1 for e in bm.faces[i].edges for g in e.link_faces if g.index in sel) >= 2]
                sel.update(add)
        log('cut plane', zc, 'seed', len(seed), 'faces', len(sel))
        kill |= sel
        continue
    seed = [f for f in bm.faces if inbox(f, b) and grayish(f, vmin)]
    sel = set(f.index for f in seed); st = list(seed)
    while st:
        f = st.pop()
        for e in f.edges:
            for g in e.link_faces:
                if g.index not in sel and inbox(g, b) and grayish(g, vfl):
                    sel.add(g.index); st.append(g)
    # fill pinholes: faces in the box whose neighbors are mostly selected (dark crease texels on the rod)
    for _ in range(3):
        add = []
        for f in bm.faces:
            if f.index in sel or not inbox(f, b): continue
            nb = set(g.index for e in f.edges for g in e.link_faces if g is not f)
            if nb and sum(1 for i in nb if i in sel) >= 2: add.append(f.index)
        sel.update(add)
    for _ in range(cut.get('grow', 2)):
        ring = set()
        for i in sel:
            for v in bm.faces[i].verts:
                for g in v.link_faces: ring.add(g.index)
        sel |= ring
    log('cut', b, 'seed', len(seed), 'faces', len(sel))
    kill |= sel

touched = set()
for i in kill:
    for v in bm.faces[i].verts: touched.add(v.index)
touched_co = [bm.verts[i].co.copy() for i in touched]
bmesh.ops.delete(bm, geom=[bm.faces[i] for i in kill], context='FACES')
# drop loose geometry and leftover islands (rod pieces cut free from the body)
bm.verts.ensure_lookup_table()
loose = [v for v in bm.verts if not v.link_faces]
bmesh.ops.delete(bm, geom=loose, context='VERTS')
bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
seen = set(); comps = []
for f in bm.faces:
    if f.index in seen: continue
    st = [f]; seen.add(f.index); c = []
    while st:
        x = st.pop(); c.append(x)
        for e in x.edges:
            for g in e.link_faces:
                if g.index not in seen: seen.add(g.index); st.append(g)
    comps.append(c)
comps.sort(key=len, reverse=True)
drop = [f for c in comps[1:] for f in c]
if drop:
    log('dropped islands', len(comps) - 1, 'faces', len(drop))
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')

# ---- holes: boundary loops
bm.verts.ensure_lookup_table(); bm.edges.ensure_lookup_table()
bnd = [e for e in bm.edges if len(e.link_faces) == 1]
adj = {}
for e in bnd:
    for v in e.verts: adj.setdefault(v, []).append(e)
used = set(); loops = []
for e in bnd:
    if e in used: continue
    loop = [e.verts[0]]; cur = e; v = e.verts[1]; used.add(e)
    ok = True
    while v is not loop[0]:
        loop.append(v)
        nxt = [x for x in adj[v] if x not in used]
        if not nxt: ok = False; break
        cur = nxt[0]; used.add(cur); v = cur.other_vert(v)
    def near_cut(v, m=0.015):
        return any(c['box'][0] - m <= v.co.x <= c['box'][3] + m and c['box'][1] - m <= v.co.y <= c['box'][4] + m and
                   c['box'][2] - m <= v.co.z <= c['box'][5] + m for c in SPEC['cuts'])
    if ok and len(loop) >= 3:
        if all(near_cut(v) for v in loop): loops.append(loop)
        else: log('skip boundary loop outside the cut (source mesh opening)', len(loop), tuple(round(x, 3) for x in loop[0].co))
log('holes', len(loops), [len(l) for l in loops])

allco = np.array([tuple(v.co) for v in bm.verts])
def vert_uv(v):
    # UV of v as seen from its boundary face
    for e in adj.get(v, []):
        f = e.link_faces[0]
        for l in f.loops:
            if l.vert is v: return l[uvl].uv.copy()
    return v.link_loops[0][uvl].uv.copy()
mat_idx = 0
new_faces = []
for loop in loops:
    n = len(loop)
    P = np.array([tuple(v.co) for v in loop]); c = P.mean(0)
    # Newell normal of the hole polygon (face normals around a cap cancel out), signed like the surrounding faces
    N = np.zeros(3)
    for i in range(n):
        p0, p1 = P[i], P[(i + 1) % n]
        N += [(p0[1] - p1[1]) * (p0[2] + p1[2]), (p0[2] - p1[2]) * (p0[0] + p1[0]), (p0[0] - p1[0]) * (p0[1] + p1[1])]
    N /= max(1e-12, np.linalg.norm(N))
    fsum = Vector((0, 0, 0))
    for v in loop:
        for f in v.link_faces: fsum += f.normal
    if np.dot(N, np.array(fsum)) < 0: N = -N
    t1 = np.cross(N, [0, 0, 1]) if abs(N[2]) < 0.9 else np.cross(N, [1, 0, 0]); t1 /= np.linalg.norm(t1); t2 = np.cross(N, t1)
    rad = np.linalg.norm(P - c, axis=1).max()
    co = np.zeros(6)
    if SPEC.get('fit'):
        # quadric h(x, y) of the surrounding surface (within 2.5 hole radii, same sheet only)
        d = allco - c; near = np.linalg.norm(d, axis=1) < max(rad * 2.5, 0.004)
        D = d[near]; X = D @ t1; Y = D @ t2; Hh = D @ N
        keep = np.abs(Hh) < rad * 0.6
        X, Y, Hh = X[keep], Y[keep], Hh[keep]
        if len(X) >= 12:
            try:
                M = np.stack([X * X, X * Y, Y * Y, X, Y, np.ones_like(X)], 1); co, *_ = np.linalg.lstsq(M, Hh, rcond=None)
            except Exception:
                co = np.zeros(6)
    hf = lambda x, y: co[0] * x * x + co[1] * x * y + co[2] * y * y + co[3] * x + co[4] * y + co[5]
    bx = (P - c) @ t1; by = (P - c) @ t2; bh = (P - c) @ N
    res = bh - hf(bx, by)
    perim = sum(np.linalg.norm(P[i] - P[(i + 1) % n]) for i in range(n))
    R = max(1, min(8, int(round(rad / (perim / n)))))
    U = np.array([tuple(vert_uv(v)) for v in loop])
    one_island = (U.max(0) - U.min(0)).max() < SPEC.get('uvSpread', 0.06)
    # per-vertex state: local x, y, residual r, uv, fixed (boundary)
    st = {}
    for i, v in enumerate(loop): st[v] = [bx[i], by[i], res[i], U[i].copy(), True]
    rings = [loop]
    for j in range(1, R):
        t = j / R; ring = []
        for i in range(n):
            v = bm.verts.new(Vector(c))
            st[v] = [bx[i] * (1 - t), by[i] * (1 - t), res[i] * (1 - t), U[i] * (1 - t) + U.mean(0) * t, False]
            ring.append(v)
        rings.append(ring)
    ctr = bm.verts.new(Vector(c)); st[ctr] = [0.0, 0.0, float(res.mean()), U.mean(0), False]
    pf = []
    def mk(vs):
        try:
            f = bm.faces.new(vs)
        except ValueError:
            return
        f.material_index = mat_idx; pf.append(f); new_faces.append(f)
    for j in range(R - 1):
        A_, B_ = rings[j], rings[j + 1]
        for i in range(n):
            i2 = (i + 1) % n
            mk([A_[i], A_[i2], B_[i2], B_[i]])
    last = rings[-1]
    for i in range(n):
        mk([last[i], last[(i + 1) % n], ctr])
    if not one_island:
        grp = []; cur = [0]
        for i in range(1, n):
            if np.linalg.norm(U[i] - U[i - 1]) < 0.02: cur.append(i)
            else: grp.append(cur); cur = [i]
        if grp and np.linalg.norm(U[0] - U[-1]) < 0.02: grp[0] = cur + grp[0]
        else: grp.append(cur)
        g = max(grp, key=len)
        Mx = np.stack([bx[g], by[g], np.ones(len(g))], 1)
        AFF, *_ = np.linalg.lstsq(Mx, U[g], rcond=None)
        for i in range(n):   # rim verts of other islands keep their own uv in their own faces; patch side uses the map
            pass
    # harmonic relaxation of x, y, residual and uv over the patch graph (rim fixed)
    inner = [v for v in st if not st[v][4]]
    nbr = {v: [e.other_vert(v) for e in v.link_edges if e.other_vert(v) in st] for v in inner}
    for _ in range(SPEC.get('relax', 60)):
        for v in inner:
            nb = nbr[v]
            if not nb: continue
            s = st[v]; k = len(nb)
            s[0] = s[0] * 0.2 + 0.8 * sum(st[w][0] for w in nb) / k
            s[1] = s[1] * 0.2 + 0.8 * sum(st[w][1] for w in nb) / k
            s[2] = s[2] * 0.2 + 0.8 * sum(st[w][2] for w in nb) / k
            s[3] = s[3] * 0.2 + 0.8 * sum((st[w][3] for w in nb), np.zeros(2)) / k
    for v in inner:
        x, y, r = st[v][0], st[v][1], st[v][2]
        v.co = Vector(c + x * t1 + y * t2 + (hf(x, y) + r) * N)
    for f in pf:
        if one_island:
            for l in f.loops: l[uvl].uv = Vector(tuple(st[l.vert][3]))
        else:   # rim spans UV islands: continue the biggest rim island by an affine map (local x, y) -> uv
            for l in f.loops:
                s_ = st[l.vert]; l[uvl].uv = Vector(tuple(np.array([s_[0], s_[1], 1.0]) @ AFF))
    log('hole', n, 'rings', R, 'uv', 'blend' if one_island else 'per-face', 'fit', bool(SPEC.get('fit')))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
bm.normal_update()
log('patch faces', len(new_faces))
# ---- recolor: leftover gray faces (stubs, patches) in a box take the UV of the nearest dark face around them
bm.faces.ensure_lookup_table()
for rc in SPEC.get('recolor', []):
    b = rc['box']; lo = rc.get('v', 0.30); sat = rc.get('sat', 0.10); pad = rc.get('pad', 0.02)
    bb = [b[0] - pad, b[1] - pad, b[2] - pad, b[3] + pad, b[4] + pad, b[5] + pad]
    gr = [f for f in bm.faces if inbox(f, b) and (lambda c: c.max() > lo and (c.max() - c.min()) < sat)(fcol(f))]
    dark = [f for f in bm.faces if inbox(f, bb) and fcol(f).max() < rc.get('dark', 0.22) and f not in gr and (not rc.get('colored') or (fcol(f).max() - fcol(f).min()) > 0.12)]
    if not gr or not dark: log('recolor none', b, len(gr), len(dark)); continue
    DC = np.array([tuple(f.calc_center_median()) for f in dark])
    for f in gr:
        k = int(np.argmin(np.linalg.norm(DC - np.array(tuple(f.calc_center_median())), axis=1)))
        u = sum((l[uvl].uv for l in dark[k].loops), Vector((0, 0))) / len(dark[k].loops)
        for l in f.loops: l[uvl].uv = u
    log('recolor', b, len(gr), 'faces')
bm.to_mesh(ob.data); bm.free()
ob.data.update()
# smooth shading everywhere (the bisected / patched faces have no imported custom normals)
bpy.context.view_layer.objects.active = ob
if ob.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
for p in ob.data.polygons: p.use_smooth = True
log('faces', f0, '->', len(ob.data.polygons), 'removed', len(kill))
# export (mesh + UVs; the textures are copied next to it by the caller)
bpy.ops.export_scene.fbx(filepath=DST, use_selection=False, object_types={'MESH'}, path_mode='STRIP', embed_textures=False,
                         mesh_smooth_type='FACE', add_leaf_bones=False)
bpy.ops.wm.save_as_mainfile(filepath=DST.replace('.fbx', '.blend'))
log('wrote', DST)
