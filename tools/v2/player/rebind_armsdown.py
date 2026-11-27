# Bind a hero rig in the scan's own arms-down pose (Nov 20, user: "a hole under Mari's arms"; lead: clean from every
# angle). Mari's scan stands arms down. The old build lifted the arms into a T-pose first (apose_lifeguard.py: arms cut
# free of the body, holes capped), bound there, and brought the arms back down at run time with a corrective shape:
# the cut-and-cap seams and the 75-degree swing at the shoulder left torn flaps and dark slots in both armpits.
#
# Here, after rig_nico.py has built the skeleton and bone-heat weights on that T-posed copy:
#   1. the cleaned scan itself (apose_lifeguard.py --orig 1: <id>_scan.npz, no cut, no caps) is brought into the rig's
#      frame (similarity fitted on the torso, which the T-pose lift does not move);
#   2. every bone is posed onto the scan (rotation about its head, Kabsch-fitted to the vertices it dominates, parents
#      first), so the skeleton stands exactly like the scan;
#   3. each scan vertex takes the weights of its twin on the rigged T-pose mesh (scan index -> T-pose vertex -> rig
#      vertex by UV and position), the few without a twin are filled from their neighbours, and the shoulder / armpit
#      region is smoothed (soft falloff across the arm-body junction);
#   4. that pose is applied as the rest: the bind (inverse bind matrices) is now the scan's arms-down pose with the scan's
#      own continuous armpit skin; LOD1 / LOD2 are decimated from it;
#   5. the bones are put back in the canonical T-pose and exported as the node transforms
#      (export_rest_position_armature=False). At run time the skeleton's rest is the same T-pose as before (every clip,
#      the retarget, IK, seats and the ragdoll unchanged); only the skin is bound arms down, so a hanging arm sits on its
#      bind pose and an aiming arm is the one that swings.
#   blender -b --disable-autoexec <rig.blend> --python-exit-code 1 -P tools/v2/player/rebind_armsdown.py -- \
#     <scan.npz> <tpose_verts.npy> <tpose_src.npy> <tpose_uv.npy> <out.glb> <meta.json> [lods=24000,7000]
import json
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector, kdtree

argv = sys.argv[sys.argv.index('--') + 1 :]
SCAN, T_NPY, SRC_NPY, UV_NPY, OUT_GLB, META = argv[:6]
LODS = [int(x) for x in (argv[6] if len(argv) > 6 else '24000,7000').split(',')]
log = lambda *a: print('[rebind]', *a, flush=True)

rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
lod_objs = sorted(
    [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('LOD')], key=lambda o: o.name
)
old = lod_objs[0]
assert old.name.startswith('LOD0'), old.name
assert np.allclose(np.array(old.matrix_world), np.eye(4), atol=1e-5), 'LOD0 has a non-identity transform'
assert np.allclose(np.array(rig.matrix_world), np.eye(4), atol=1e-5), 'rig has a non-identity transform'
for b in rig.pose.bones:
    b.matrix_basis = Matrix.Identity(4)
bpy.context.view_layer.update()
me0 = old.data
N0 = len(me0.vertices)
R0 = np.array([list(v.co) for v in me0.vertices])

# ---------------------------------------------------------------- scan, and its twin on the rigged T-pose mesh
S = np.load(SCAN)
SV = S['verts'].copy()
NS = len(SV)
P3 = np.load(T_NPY).astype(np.float64)
SRC = np.load(SRC_NPY)
UV3 = np.load(UV_NPY).astype(np.float64)
UVR = np.zeros((N0, 2))
for lp in me0.loops:
    UVR[lp.vertex_index] = me0.uv_layers[0].data[lp.index].uv
# apose output vertex -> rig vertex: same UV, nearest position (the rig straightens the arms / legs by centimeters)
kd = kdtree.KDTree(N0)
for i in range(N0):
    kd.insert(Vector((UVR[i, 0], UVR[i, 1], 0)), i)
kd.balance()
rig_of = np.full(len(P3), -1, np.int64)
for i in range(len(P3)):
    near = [j for _, j, d in kd.find_n(Vector((UV3[i, 0], UV3[i, 1], 0)), 6) if d < 1e-4]
    if near:
        j = min(near, key=lambda j: np.sum((R0[j] - P3[i]) ** 2))
        if np.linalg.norm(R0[j] - P3[i]) < 0.15:
            rig_of[i] = j
# scan vertex -> rig vertex
twin = np.full(NS, -1, np.int64)
for i in np.where((SRC >= 0) & (rig_of >= 0))[0]:
    twin[SRC[i]] = rig_of[i]
log('scan verts', NS, 'with a rig twin', int((twin >= 0).sum()))

# scan -> rig frame: scale + translation fitted on the torso / legs (not moved by the T-pose lift)
H = R0[:, 2].max()
has = np.where(twin >= 0)[0]
A = SV[has]
B = R0[twin[has]]
core = (np.abs(B[:, 0]) < 0.11) & (B[:, 2] > 0.2 * H) & (B[:, 2] < 0.72 * H)
ca, cb = A[core].mean(0), B[core].mean(0)
sc = np.sqrt(((B[core] - cb) ** 2).sum() / ((A[core] - ca) ** 2).sum())
SV = (SV - ca) * sc + cb
log('frame fit: scale %.5f shift %s, torso rms %.4f m' % (sc, np.round(cb - ca, 4), float(np.sqrt(((SV[has][core] - B[core]) ** 2).sum(1).mean()))))

# ---------------------------------------------------------------- the tank top's armhole hem, welded onto the skin
# (Nov 20, lead: "the jagged tear when aiming"): the scan's armhole hem is a raised cloth rim standing a few mm off the
# skin. Cloth vertices (bright, unsaturated albedo) around the armholes within WELD_D of skin are pulled onto the skin
# surface (+1.5 mm), the closer the more, and take the weights of the skin under them. REBIND_ALBEDO = the albedo.
# Offline (tools/v2/player/pose_render.py) this softened the standing back crease together with the hang corrective;
# a wider weld (20 mm, darker cloth) left ragged hem lines and did not close the rifle tear.
WELD_D = 0.014
welded = np.zeros(NS, bool)
weld_src = np.full(NS, -1, np.int64)
ALB = __import__('os').environ.get('REBIND_ALBEDO')
if ALB:
    img = bpy.data.images.load(ALB)
    aw, ah = img.size
    alb = np.empty(aw * ah * 4, np.float32)
    img.pixels.foreach_get(alb)
    alb = alb.reshape(ah, aw, 4)[:, :, :3]  # bottom row first, like Blender UVs
    vuv = np.zeros((NS, 2))
    vuv[S['loop_vert']] = S['loop_uv']
    px = np.clip((vuv[:, 0] * aw).astype(int), 0, aw - 1)
    py = np.clip((vuv[:, 1] * ah).astype(int), 0, ah - 1)
    col = alb[py, px]
    lum = col @ np.array([0.3, 0.59, 0.11])
    sat = col.max(1) - col.min(1)
    cloth = (lum > 0.62) & (sat < 0.12)
    skin = (col[:, 0] > col[:, 2] * 1.15) & (lum > 0.2) & (lum < 0.75) & (sat > 0.12)
    Hs = SV[:, 2].max()
    zone_w = (SV[:, 2] > 0.66 * Hs) & (SV[:, 2] < 0.84 * Hs) & (np.abs(SV[:, 0]) > 0.07) & (np.abs(SV[:, 0]) < 0.26)
    sk_idx = np.where(skin & zone_w)[0]
    kd_s = kdtree.KDTree(len(sk_idx))
    for j, i in enumerate(sk_idx):
        kd_s.insert(Vector(SV[i]), j)
    kd_s.balance()
    fn = np.zeros((NS, 3))
    for st, tt in zip(S['loop_start'], S['loop_total']):
        ids = S['loop_vert'][st : st + tt]
        fn[ids] += np.cross(SV[ids[1]] - SV[ids[0]], SV[ids[2]] - SV[ids[0]])
    fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    for i in np.where(cloth & zone_w)[0]:
        co, j, d = kd_s.find(Vector(SV[i]))
        if j is None or d > WELD_D:
            continue
        k = sk_idx[j]
        t = 1 - d / WELD_D
        t = t * t * (3 - 2 * t)
        SV[i] = SV[i] * (1 - t) + (SV[k] + fn[k] * 0.0015) * t
        welded[i] = True
        weld_src[i] = k
    log('hem weld: cloth verts welded', int(welded.sum()), 'skin candidates', len(sk_idx))

# ---------------------------------------------------------------- weights of the rig mesh (dense)
names = [g.name for g in old.vertex_groups]
G = len(names)
W0 = np.zeros((N0, G))
for v in me0.vertices:
    for e in v.groups:
        W0[v.index, e.group] = e.weight

# ---------------------------------------------------------------- pose every bone onto the scan
pb = rig.pose.bones
arm = rig.data
gi = {n: k for k, n in enumerate(names)}
rest_T = {b.name: b.matrix_local.copy() for b in arm.bones}
M = {}  # bone -> armature-space 4x4 of its pose transform (posed = M @ rest)


def kabsch(Aa, Bb):
    U, _, Vt = np.linalg.svd(Aa.T @ Bb)
    d = np.sign(np.linalg.det(Vt.T @ U.T))
    return Vt.T @ np.diag([1, 1, d]) @ U.T


def walk(b):
    yield b
    for c in b.children:
        yield from walk(c)


root = next(b for b in arm.bones if b.parent is None)
fitted = 0
for b in walk(root):
    Mp = M[b.parent.name] if b.parent else Matrix.Identity(4)
    k = gi.get(b.name)
    sel = np.zeros(0, np.int64)
    if k is not None:
        dom = W0[twin[has], k]
        sel = has[(dom > 0.6) & (dom >= W0[twin[has]].max(1) - 1e-6)]
    if len(sel) >= 12 and b.parent is not None:
        h = np.array(b.head_local)
        Mpi = np.array(Mp.inverted())
        tgt = (Mpi[:3, :3] @ SV[sel].T).T + Mpi[:3, 3]
        Rm = kabsch(R0[twin[sel]] - h, tgt - h)
        L = Matrix.Translation(Vector(h)) @ Matrix(Rm.tolist()).to_4x4() @ Matrix.Translation(Vector(-h))
        M[b.name] = Mp @ L
        fitted += 1
    else:
        M[b.name] = Mp
for b in walk(root):
    pb[b.name].matrix = M[b.name] @ rest_T[b.name]
    bpy.context.view_layer.update()
log('bones fitted', fitted, 'of', len(arm.bones))

# check: the rig mesh skinned into this pose vs the scan (arms only matter)
dg = bpy.context.evaluated_depsgraph_get()
Q = np.array([list(v.co) for v in old.evaluated_get(dg).data.vertices])
err = np.linalg.norm(Q[twin[has]] - SV[has], axis=1)
log('posed rig vs scan: median %.4f p95 %.4f m' % (float(np.median(err)), float(np.percentile(err, 95))))

# ---------------------------------------------------------------- the scan mesh, weighted
mesh = bpy.data.meshes.new('LOD0_body')
ls, lt, lv, luv = S['loop_start'], S['loop_total'], S['loop_vert'], S['loop_uv']
mesh.vertices.add(NS)
mesh.vertices.foreach_set('co', SV.astype(np.float32).ravel())
mesh.loops.add(len(lv))
mesh.loops.foreach_set('vertex_index', lv)
mesh.polygons.add(len(ls))
mesh.polygons.foreach_set('loop_start', ls)
mesh.polygons.foreach_set('loop_total', lt)
mesh.uv_layers.new(name='UVMap')
mesh.uv_layers[0].data.foreach_set('uv', luv.astype(np.float32).ravel())
mesh.update(calc_edges=True)
mesh.validate()
for p in mesh.polygons:
    p.use_smooth = True
E = np.zeros(len(mesh.edges) * 2, np.int64)
mesh.edges.foreach_get('vertices', E)
E = E.reshape(-1, 2)
DEG = np.bincount(E.ravel(), minlength=NS).astype(np.float64)


def nmean(X):
    acc = np.zeros_like(X)
    np.add.at(acc, E[:, 0], X[E[:, 1]])
    np.add.at(acc, E[:, 1], X[E[:, 0]])
    return acc / np.maximum(DEG, 1)[:, None]


W = np.zeros((NS, G))
W[has] = W0[twin[has]]
miss = twin < 0
for _ in range(200):
    if not miss.any():
        break
    W[miss] = nmean(W)[miss]
# anything still empty (a small island with no twin at all): the weights of the nearest weighted vertex
empty = W.sum(1) < 1e-6
if empty.any():
    good = np.where(~empty)[0]
    kg = kdtree.KDTree(len(good))
    for j, i in enumerate(good):
        kg.insert(Vector(SV[i]), j)
    kg.balance()
    for i in np.where(empty)[0]:
        W[i] = W[good[kg.find(Vector(SV[i]))[1]]]
    log('islands without a twin: verts', int(empty.sum()))
# welded hem vertices move with the skin under them
if welded.any():
    W[welded] = W[weld_src[welded]]
# soft falloff across the arm-body junction: a few smoothing passes on the shoulder / armpit region (arms down)
ARMISH = [gi[n] for n in gi if any(t in n for t in ('Shoulder', 'LeftArm', 'RightArm'))]
zone = (W[:, ARMISH].sum(1) > 0.02) & (SV[:, 2] > 0.62 * H) & (SV[:, 2] < 0.86 * H)
# (Nov 20 test: 6 passes spread arm weight over the back, and a raised (aiming) arm pulled the back into a balloon)
for _ in range(int(__import__('os').environ.get('REBIND_SMOOTH', '1'))):
    W[zone] = 0.5 * W[zone] + 0.5 * nmean(W)[zone]
# Hand smoothing (Nov 21, REBIND_HAND_SMOOTH passes, default 6): fused fingers bend as one block, so the finger weights
# are relaxed over the hand's mesh (hand + finger bones only, renormalized) to keep a curling block and the back of the
# hand from tearing where the bands and the knuckle line meet.
HANDB = [gi[n] for n in gi if 'Hand' in n]
FINGB = [gi[n] for n in gi if any(f in n for f in ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky'))]
if FINGB:
    hz = (W[:, FINGB].sum(1) > 0.01)
    for _ in range(3):
        hz = hz | (nmean(hz[:, None].astype(float))[:, 0] > 0)
    hz &= W[:, HANDB].sum(1) > 0.5
    for _ in range(int(__import__('os').environ.get('REBIND_HAND_SMOOTH', '6'))):
        Wh = W[:, HANDB]
        Wh[hz] = 0.5 * Wh[hz] + 0.5 * nmean(Wh)[hz]
        W[:, HANDB] = Wh
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    log('hand smoothing: verts', int(hz.sum()))
# Armpit band respread (Nov 21, REBIND_BAND = band width in m, default 0.09, 0 = off): where upper-arm skin meets chest / back skin the
# scan has vertices bound fully to the arm right next to vertices bound fully to the spine, and a raised arm tore the
# skin between them into flaps. Within BAND of that junction the shoulder-girdle weights (upper arm, clavicle, Spine1,
# Spine2) are averaged over Euclidean neighbors (a Gaussian, so the arm's inner skin and the touching side of the chest
# share weights even where the mesh does not connect them), faded in from the band's edge, then renormalized.
BAND = float(__import__('os').environ.get('REBIND_BAND', '0.09'))
if BAND > 0:
    GIRDLE = [gi[n] for n in gi if any(n.endswith(t) for t in ('LeftArm', 'RightArm', 'LeftShoulder', 'RightShoulder', 'Spine1', 'Spine2'))]
    ARMC = [gi[n] for n in gi if n.endswith('LeftArm') or n.endswith('RightArm')]
    a = W[:, ARMC].sum(1)
    junc = np.where((a > 0.08) & (a < 0.92) & (SV[:, 2] > 0.6 * H) & (SV[:, 2] < 0.86 * H))[0]
    kj = kdtree.KDTree(len(junc))
    for j, i in enumerate(junc):
        kj.insert(Vector(SV[i]), j)
    kj.balance()
    dj = np.array([kj.find(Vector(p))[2] for p in SV])
    band = np.where(dj < BAND)[0]
    kb = kdtree.KDTree(len(band))
    for j, i in enumerate(band):
        kb.insert(Vector(SV[i]), i)
    kb.balance()
    sig = BAND / 2.5
    Wg = W[:, GIRDLE]
    newg = Wg.copy()
    for i in band:
        hits = kb.find_range(Vector(SV[i]), 2 * sig)
        idx = np.array([h[1] for h in hits])
        dd = np.array([h[2] for h in hits])
        k = np.exp(-0.5 * (dd / sig) ** 2)
        avg = (Wg[idx] * k[:, None]).sum(0) / k.sum()
        f = np.clip((BAND - dj[i]) / (0.5 * BAND), 0, 1)
        f = f * f * (3 - 2 * f)
        newg[i] = Wg[i] * (1 - f) + avg * f
    W[:, GIRDLE] = newg
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    log('armpit band respread: junction', len(junc), 'band verts', len(band), 'width', BAND)
# max 4 influences, normalized
top = np.argsort(-W, axis=1)[:, :4]
W4 = np.zeros_like(W)
np.put_along_axis(W4, top, np.take_along_axis(W, top, 1), 1)
W4 /= np.maximum(W4.sum(1, keepdims=True), 1e-9)
log('weights: filled', int(miss.sum()), 'smoothed zone', int(zone.sum()))

ob = bpy.data.objects.new('LOD0_body', mesh)
bpy.context.scene.collection.objects.link(ob)
ob.data.materials.append(old.data.materials[0])
for n in names:
    ob.vertex_groups.new(name=n)
for g in range(G):
    idx = np.where(W4[:, g] > 1e-4)[0]
    vg = ob.vertex_groups[names[g]]
    for i in idx:
        vg.add([int(i)], float(W4[i, g]), 'REPLACE')

# the T-pose-bound mesh and its weights, for the raised-arm corrective (raised_corrective.py: its shape when the
# arms are up is the target there)
np.savez(
    OUT_GLB.replace('.glb', '_tbind.npz'),
    R0=R0,
    W0=W0,
    names=np.array(names),
    twin=twin,
    bones=np.array(list(rest_T)),
    restT=np.array([np.array(rest_T[n]) for n in rest_T]),
)
# ---------------------------------------------------------------- LODs from the scan, old meshes out
olds = {o.name: o for o in lod_objs}
for o in lod_objs:
    bpy.data.objects.remove(o, do_unlink=True)
ob.name = 'LOD0_body'
ob.data.name = 'LOD0_body'
lods = [ob]
tris0 = sum(len(p.vertices) - 2 for p in mesh.polygons)
for li, target in enumerate(LODS, start=1):
    o = ob.copy()
    o.data = ob.data.copy()
    o.name = 'LOD%d_body' % li
    o.data.name = o.name
    bpy.context.scene.collection.objects.link(o)
    md = o.modifiers.new('dec', 'DECIMATE')
    md.decimate_type = 'COLLAPSE'
    md.ratio = min(1.0, target / tris0)
    md.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier='dec')
    lods.append(o)
for o in lods:
    o.parent = rig
    md = o.modifiers.new('Armature', 'ARMATURE')
    md.object = rig

# ---------------------------------------------------------------- bind = this pose; nodes = the canonical T-pose
bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='POSE')
bpy.ops.pose.armature_apply(selected=False)
bpy.ops.object.mode_set(mode='OBJECT')
# (the apply re-creates the bone data: look the bones up again)
pb = rig.pose.bones
root = next(b for b in rig.data.bones if b.parent is None)
for b in walk(root):
    pb[b.name].matrix = rest_T[b.name]
    bpy.context.view_layer.update()
for o in lods:
    for v in o.data.vertices:
        if not v.groups:
            raise SystemExit('unweighted vertex in ' + o.name)

bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True)
for o in lods:
    o.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.gltf(
    filepath=OUT_GLB,
    export_format='GLB',
    use_selection=True,
    export_animations=False,
    export_skins=True,
    export_all_influences=False,
    export_morph=False,
    export_materials='PLACEHOLDER',
    export_image_format='NONE',
    export_yup=True,
    export_tangents=False,
    export_normals=True,
    export_def_bones=True,
    export_rest_position_armature=False,
)
bpy.ops.wm.save_mainfile()
meta = json.load(open(META))
meta.pop('corrective', None)
meta['bind'] = 'arms-down scan pose (tools/v2/player/rebind_armsdown.py); node rest = T-pose'
meta['tris'] = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in lods}
json.dump(meta, open(META, 'w'), indent=1)
log('wrote', OUT_GLB, meta['tris'])
