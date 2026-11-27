# Deformation audit and fix for rigged people (Nov 20 overnight, user: the guards "don't look well rigged").
# Opens a person's rig blend (tools/v2/npcs/out/blend/<id>.blend, written by rig_person.py), poses it in full
# bends (arm raised / down, elbow, wrist bend + twist, deep crouch, sit, leg out, neck turn, aim) and scores each
# joint region of each LOD with linear blend skinning done here in numpy (the same math as three.js):
#   crease    an edge whose fold angle grows by more than 60 degrees and ends sharper than 75 (ridges, pinches)
#   collapse  a triangle that keeps less than 30 % of its rest area (volume loss, candy-wrapper twist)
#   stretch   an edge longer than 2.5x its rest length (stray vertices pulled by a far bone)
# Fix: per joint, the skin weights near the joint are smoothed over the mesh (Laplacian, distance falloff) with the
# iteration count and radius that score best over that joint's poses; then at most 4 influences, normalized. Writes
# the weights back, re-exports the GLB exactly as rig_person.py does and saves the blend.
#   blender -b --python-exit-code 1 -P tools/v2/npcs/deform_fix.py -- --id p201 [--fix 1] [--out public/assets/npc/people]
#     [--report docs/v2/reports/deform/p201.json] [--shots docs/v2/shots/rig_nov20]
# Never runs anything from downloads; only reads the blend.
import bpy, sys, json, math, os
import numpy as np
from mathutils import Vector, Matrix, Quaternion

argv = sys.argv[sys.argv.index('--') + 1:]
A = {}
i = 0
while i < len(argv):
    if argv[i].startswith('--'):
        nxt = argv[i + 1] if i + 1 < len(argv) and not argv[i + 1].startswith('--') else True
        A[argv[i][2:]] = nxt
        i += 2 if nxt is not True else 1
    else:
        i += 1
PID = A['id']
BLEND = A.get('blend', 'tools/v2/npcs/out/blend/%s.blend' % PID)
OUT = A.get('out', 'public/assets/npc/people')
FIX = str(A.get('fix', '0')) == '1'
REPORT = A.get('report')
SHOTS = A.get('shots')
log = lambda *a: print('[deform]', PID, *a, flush=True)

bpy.ops.wm.open_mainfile(filepath=BLEND)
rig = bpy.data.objects['Armature']
lods = sorted([o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('LOD')], key=lambda o: o.name)
bones = [b.name for b in rig.data.bones]
BI = {n: k for k, n in enumerate(bones)}
H = max(v.co.z for v in lods[0].data.vertices)
P = lambda n: 'mixamorig:' + n

# ---------------------------------------------------------------- poses (world space, from the canonical T-pose)
def pose_reset():
    for pb in rig.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()

def aim(n, want, twist=0.0):
    """turn bone n (about its head) so it points along want; then twist (degrees) about its own axis"""
    pb = rig.pose.bones[P(n)]
    bpy.context.view_layer.update()
    m = pb.matrix.copy()
    head = m.to_translation()
    cur = (pb.tail - pb.head).normalized()
    R = cur.rotation_difference(Vector(want).normalized()).to_matrix().to_4x4()
    if twist:
        R = Matrix.Rotation(math.radians(twist), 4, Vector(want).normalized()) @ R
    pb.matrix = Matrix.Translation(head) @ R @ Matrix.Translation(-head) @ m
    bpy.context.view_layer.update()

def turn(n, axis, deg):
    pb = rig.pose.bones[P(n)]
    bpy.context.view_layer.update()
    m = pb.matrix.copy()
    head = m.to_translation()
    R = Matrix.Rotation(math.radians(deg), 4, Vector(axis))
    pb.matrix = Matrix.Translation(head) @ R @ Matrix.Translation(-head) @ m
    bpy.context.view_layer.update()

def bend_dir(base, deg, toward):
    """unit vector deg degrees from base, rotated toward the direction toward"""
    b = Vector(base).normalized()
    t = (Vector(toward) - b * Vector(toward).dot(b)).normalized()
    a = math.radians(deg)
    return tuple(b * math.cos(a) + t * math.sin(a))

# front of the body is -Y, up +Z, the left arm lies along +X
def pose_arm_up(S, sx):
    aim(S + 'Arm', (0.25 * sx, 0, 1))
def pose_arm_down(S, sx):
    aim(S + 'Arm', (0.18 * sx, 0.02, -1))
def pose_elbow(S, sx):
    aim(S + 'Arm', (0.25 * sx, -0.2, -1))
    up = Vector((0.25 * sx, -0.2, -1)).normalized()
    aim(S + 'ForeArm', bend_dir(up, 140, (0, -1, 0.3)))
def pose_wrist(S, sx):
    aim(S + 'ForeArm', (sx, 0, 0), twist=0)
    aim(S + 'Hand', bend_dir((sx, 0, 0), 70, (0, 0, -1)), twist=80 * sx)
def pose_crouch(S, sx):
    aim(S + 'UpLeg', (0.25 * sx, -1, 0.15))
    th = Vector((0.25 * sx, -1, 0.15)).normalized()
    aim(S + 'Leg', bend_dir(th, 145, (0, 0.2, -1)))
    aim(S + 'Foot', (0, -1, -0.2))
def pose_sit(S, sx):
    aim(S + 'UpLeg', (0.08 * sx, -1, 0))
    aim(S + 'Leg', (0.02 * sx, -0.1, -1))
    aim(S + 'Foot', (0, -1, -0.3))
def pose_leg_out(S, sx):
    aim(S + 'UpLeg', (0.8 * sx, -0.1, -0.6))
def pose_neck(S, sx):
    turn('Neck', (1, 0, 0), 20)
    turn('Head', (0, 0, 1), 70 * sx)
    turn('Head', (0, 1, 0), 20 * sx)
def pose_aim(S, sx):
    turn('Spine1', (0, 0, 1), -25 * sx)
    aim(S + 'Arm', (0.25 * sx, -1, 0.05))
    aim(S + 'ForeArm', (-0.2 * sx, -1, 0.15))
    aim(S + 'Hand', (-0.2 * sx, -1, 0.15))

# joint -> (pivot bone, poses); each pose is run for the left and the right side
JOINTS = {
    'shoulder': ('Arm', [pose_arm_up, pose_arm_down, pose_aim]),
    'elbow': ('ForeArm', [pose_elbow, pose_aim]),
    'wrist': ('Hand', [pose_wrist]),
    'hip': ('UpLeg', [pose_crouch, pose_sit, pose_leg_out]),
    'knee': ('Leg', [pose_crouch, pose_sit]),
    'neck': ('Neck', [pose_neck]),
}
RADIUS = {'shoulder': 0.11, 'elbow': 0.075, 'wrist': 0.06, 'hip': 0.13, 'knee': 0.09, 'neck': 0.09}  # x height

def skin_mats():
    bpy.context.view_layer.update()
    M = np.zeros((len(bones), 4, 4))
    for k, n in enumerate(bones):
        pb = rig.pose.bones[n]
        M[k] = np.array(pb.matrix @ rig.data.bones[n].matrix_local.inverted())
    return M

def run_pose(fn, S, sx):
    pose_reset()
    fn(S, sx)
    return skin_mats()

# ---------------------------------------------------------------- mesh data
class MeshData:
    def __init__(self, o):
        me = o.data
        me.calc_loop_triangles()
        self.o = o
        self.X = np.array([v.co for v in me.vertices])
        self.T = np.array([t.vertices[:] for t in me.loop_triangles])
        self.E = np.array([e.vertices[:] for e in me.edges])
        n = len(self.X)
        gname = {g.index: g.name for g in o.vertex_groups}
        W = np.zeros((n, len(bones)))
        for v in me.vertices:
            for g in v.groups:
                nm = gname[g.group]
                if nm in BI:
                    W[v.index, BI[nm]] = g.weight
        s = W.sum(1, keepdims=True)
        s[s == 0] = 1
        self.W0 = W / s
        # edge -> two triangles (fold angles)
        from collections import defaultdict
        ef = defaultdict(list)
        for ti, (a, b, c) in enumerate(self.T):
            for u, w in ((a, b), (b, c), (c, a)):
                ef[(min(u, w), max(u, w))].append(ti)
        pairs = [(k, f) for k, f in ef.items() if len(f) == 2]
        self.FE = np.array([k for k, _ in pairs]) if pairs else np.zeros((0, 2), int)
        self.FF = np.array([f for _, f in pairs]) if pairs else np.zeros((0, 2), int)
        # neighbor lists for smoothing (sparse as index arrays)
        self.nb_i = np.concatenate([self.E[:, 0], self.E[:, 1]])
        self.nb_j = np.concatenate([self.E[:, 1], self.E[:, 0]])
        self.deg = np.bincount(self.nb_i, minlength=n).astype(float)
        self.rest = self.geom(self.X)

    def skin(self, W, M):
        Xh = np.c_[self.X, np.ones(len(self.X))]
        out = np.zeros_like(self.X)
        nzb = np.nonzero(W.sum(0) > 0)[0]
        for k in nzb:
            w = W[:, k]
            m = w > 0
            out[m] += w[m, None] * (Xh[m] @ M[k].T)[:, :3]
        return out

    def geom(self, Y):
        a, b, c = Y[self.T[:, 0]], Y[self.T[:, 1]], Y[self.T[:, 2]]
        N = np.cross(b - a, c - a)
        area = np.linalg.norm(N, axis=1) * 0.5
        Nn = N / np.maximum(1e-12, np.linalg.norm(N, axis=1))[:, None]
        el = np.linalg.norm(Y[self.E[:, 0]] - Y[self.E[:, 1]], axis=1)
        if len(self.FF):
            d = np.clip((Nn[self.FF[:, 0]] * Nn[self.FF[:, 1]]).sum(1), -1, 1)
            fold = np.degrees(np.arccos(d))
        else:
            fold = np.zeros(0)
        return area, el, fold

    def score(self, Y, mask_v):
        """defects inside the region (vertex mask)"""
        ar, el, fold = self.geom(Y)
        a0, e0, f0 = self.rest
        tm = mask_v[self.T].any(1)
        em = mask_v[self.E].any(1)
        fm = mask_v[self.FE].any(1) if len(self.FE) else np.zeros(0, bool)
        # only defects big enough to see at close range: triangles over 12 mm2, stretches that add more than 1.5 cm,
        # folds between faces of that size (millimeter slivers of the decimated scan fold and stretch invisibly)
        ok = a0 > 1.2e-5
        ratio = np.where(ok, ar / np.maximum(a0, 1e-12), 1)
        collapse = int(((ratio < 0.3) & tm & ok).sum())
        stretched = (el / np.maximum(e0, 1e-9) > 2.5) & (el - e0 > 0.015)
        stretch = int((stretched & em).sum())
        # anywhere on the body: an edge pulled to 2.5x by this pose is a stray vertex (a far bone holds it)
        spikes = int(stretched.sum())
        big = ok[self.FF].all(1) if len(self.FF) else np.zeros(0, bool)
        crease = int((((fold - f0) > 60) & (fold > 75) & fm & big).sum())
        # overall area distortion in the region (a soft volume measure)
        dist = float(np.abs(np.log(np.clip(ratio[tm & ok], 0.05, 20))).mean()) if (tm & ok).any() else 0.0
        return {'crease': crease, 'collapse': collapse, 'stretch': stretch, 'dist': round(dist, 4), 'tris': int(tm.sum()), 'spikes': spikes}

def total(s):
    return s['crease'] + s['collapse'] + 3 * s['stretch'] + 5 * s['spikes'] + 40 * s['dist']

def region(md, joint, side, scale=1.0):
    bn = JOINTS[joint][0]
    name = P(bn) if joint == 'neck' else P(side + bn)
    head = np.array(rig.data.bones[name].head_local)
    r = RADIUS[joint] * H * scale
    d = np.linalg.norm(md.X - head, axis=1)
    return d, r

def smooth(md, W, joint_masks, iters, alpha=0.5):
    """Laplacian smoothing of the weights, each vertex blended by its falloff f (0..1)"""
    W = W.copy()
    f = joint_masks
    for _ in range(iters):
        S = np.zeros_like(W)
        np.add.at(S, md.nb_i, W[md.nb_j])
        avg = S / np.maximum(md.deg, 1)[:, None]
        has = (md.deg > 0)[:, None]
        k = (alpha * f)[:, None] * has
        W = W * (1 - k) + avg * k
    return W

SEG = np.array([[list(rig.data.bones[n].head_local), list(rig.data.bones[n].tail_local)] for n in bones])

def seg_dist(X, k):
    a, b = SEG[k]
    ab = b - a
    t = np.clip(((X - a) @ ab) / max(1e-9, ab @ ab), 0, 1)
    return np.linalg.norm(X - (a + t[:, None] * ab), axis=1)

def prune_far(md, W):
    """drop influences of bones far from the vertex compared with its nearest weighted bone (stray vertices: bone
    heat hands bits of the belt kit or a cord to an arm bone, and they stretch into spikes when the arm moves)"""
    W = W.copy()
    used = np.nonzero(W.sum(0) > 0)[0]
    D = np.full(W.shape, np.inf)
    for k in used:
        m = W[:, k] > 0
        D[m, k] = seg_dist(md.X[m], k)
    dmin = D.min(1)
    far = (D > np.maximum(2.5 * dmin[:, None] + 0.05, 0.15 * H / 1.8)) & (W > 0)
    keep_any = (W * ~far).sum(1) > 0
    far &= keep_any[:, None]
    W[far] = 0
    return W, int(far.any(1).sum())

def limit4(W):
    W = W.copy()
    if W.shape[1] > 4:
        idx = np.argsort(-W, axis=1)[:, 4:]
        np.put_along_axis(W, idx, 0, axis=1)
    W[W < 0.01] = 0
    s = W.sum(1, keepdims=True)
    s[s == 0] = 1
    return W / s

SIDES = (('Left', 1), ('Right', -1))
POSES = {}
for joint, (_, fns) in JOINTS.items():
    for fn in fns:
        for S, sx in SIDES if joint != 'neck' else (('Left', 1), ('Right', -1)):
            POSES[(joint, fn.__name__, S)] = run_pose(fn, S, sx)
pose_reset()

def joint_score(md, W, joint):
    tot = {'crease': 0, 'collapse': 0, 'stretch': 0, 'dist': 0.0, 'tris': 0, 'spikes': 0}
    for (j, fname, S), M in POSES.items():
        if j != joint:
            continue
        d, r = region(md, joint, S)
        s = md.score(md.skin(W, M), d < r)
        for k in tot:
            tot[k] += s[k]
    tot['dist'] = round(tot['dist'], 4)
    # defects per 1000 region triangles (comparable across meshes of different density)
    tot['rate'] = round(1000 * (tot['crease'] + tot['collapse'] + 3 * tot['stretch']) / max(1, tot['tris']), 2)
    return tot

report = {'id': PID, 'lods': {}}
for o in lods:
    md = MeshData(o)
    Wb = limit4(md.W0)
    W = Wb
    pruned = 0
    if FIX:
        Wp, pruned = prune_far(md, Wb)
        Wp = limit4(Wp)
        # keep the prune only where it pays: per joint the better of the two
        tp = sum(total(joint_score(md, Wp, j)) for j in JOINTS)
        tb0 = sum(total(joint_score(md, Wb, j)) for j in JOINTS)
        if tp < tb0:
            W = Wp
        else:
            pruned = 0
    rep = {'before': {}, 'after': {}, 'choice': {}, 'pruned': pruned}
    for joint in JOINTS:
        rep['before'][joint] = joint_score(md, Wb, joint)
        best = (total(joint_score(md, W, joint)), 0, 1.0, W)
        if FIX:
            for iters in (4, 10, 20, 40):
                for rs in (1.0, 1.5):
                    F = np.zeros(len(md.X))
                    for S, _ in SIDES if joint != 'neck' else (('Left', 1),):
                        d, r = region(md, joint, S, rs)
                        F = np.maximum(F, np.clip(1 - d / r, 0, 1) ** 0.5)
                    W2 = limit4(smooth(md, W, F, iters))
                    t = total(joint_score(md, W2, joint))
                    if t < best[0] * 0.97:
                        best = (t, iters, rs, W2)
            W = best[3]
            rep['choice'][joint] = {'iters': best[1], 'radius': best[2]}
            rep['after'][joint] = joint_score(md, W, joint)
    if FIX:
        # stray vertices: the ends of every edge a test pose pulls to 2.5x, plus two rings around them, take their
        # neighbors' weights (a jagged weight seam or a bit of the waist given to a thigh); kept when it pays
        def spike_verts(Wt):
            vs = set()
            for M in POSES.values():
                Y = md.skin(Wt, M)
                el = np.linalg.norm(Y[md.E[:, 0]] - Y[md.E[:, 1]], axis=1)
                bad = (el / np.maximum(md.rest[1], 1e-9) > 2.5) & (el - md.rest[1] > 0.015)
                vs.update(md.E[bad].ravel().tolist())
            return vs
        for rnd in range(3):
            vs = spike_verts(W)
            if not vs:
                break
            F = np.zeros(len(md.X))
            F[list(vs)] = 1
            for _ in range(2):
                G = np.zeros(len(md.X))
                np.add.at(G, md.nb_i, F[md.nb_j])
                F = np.maximum(F, (G > 0) * 0.7)
            W2 = limit4(smooth(md, W, F, 12))
            t0 = sum(total(joint_score(md, W, j)) for j in JOINTS)
            t1 = sum(total(joint_score(md, W2, j)) for j in JOINTS)
            log(o.name, 'stray pass', rnd, len(vs), 'verts', round(t0, 1), '->', round(t1, 1))
            if t1 >= t0:
                break
            W = W2
        for joint in JOINTS:
            rep['after'][joint] = joint_score(md, W, joint)
    report['lods'][o.name] = rep
    tb = sum(total(v) for v in rep['before'].values())
    ta = sum(total(v) for v in rep['after'].values()) if FIX else tb
    report['lods'][o.name]['total'] = [round(tb, 1), round(ta, 1)]
    log(o.name, 'score', round(tb, 1), '->', round(ta, 1), 'pruned', pruned, json.dumps(rep['choice']))
    if FIX:
        md.Wfix = W
        o['_Wfix'] = 1
        # write back (max 4 influences)
        for g in list(o.vertex_groups):
            o.vertex_groups.remove(g)
        groups = [o.vertex_groups.new(name=n) for n in bones]
        nz = np.nonzero(W)
        for vi, k in zip(*nz):
            groups[k].add([int(vi)], float(W[vi, k]), 'REPLACE')

if REPORT:
    os.makedirs(os.path.dirname(REPORT), exist_ok=True)
    json.dump(report, open(REPORT, 'w'), indent=1)

if FIX:
    pose_reset()
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    for o in lods:
        o.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, PID + '.glb'), export_format='GLB', use_selection=True,
                              export_animations=False, export_skins=True, export_all_influences=False,
                              export_materials='PLACEHOLDER', export_image_format='NONE', export_yup=True,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
                              export_draco_position_quantization=14, export_draco_normal_quantization=10,
                              export_draco_texcoord_quantization=12, export_draco_generic_quantization=12,
                              export_tangents=False, export_normals=True, export_def_bones=True,
                              export_rest_position_armature=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND.replace('.blend', '_fixed.blend'))
    log('exported', os.path.join(OUT, PID + '.glb'))
