# Raised-arm corrective shapes for a hero bound arms down (rebind_armsdown.py), Nov 20. The arms-down bind keeps the
# hanging / walking / running armpits clean, but an arm lifted ~90 degrees from it (aiming, the T-pose) balloons the
# back of the shoulder. The old T-pose-bound mesh is clean there, so it is the target: for each side and each of two
# raised poses (arm out to the side = the T-pose, arm forward = aiming) the shape is
#   (T-bound mesh skinned into the pose) - (arms-down-bound scan skinned into the pose),
# both skinned like the game does (dual quaternions mixed with 15% linear, src/player/dqSkinning.js), taken back into
# the bind space through each vertex's blended bone matrix, limited to the shoulder region, smoothed. Keys
# 'armUpSideL/R' and 'armUpFwdL/R'; the game blends them in by the upper arm's elevation (smooth ramp) and split
# between side and forward by its direction (src/player/mari/shoulders.js).
#   blender -b --disable-autoexec <rebound.blend> --python-exit-code 1 -P tools/v2/player/raised_corrective.py -- \
#     <tbind.npz> <out.glb> <meta.json>
import json
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1 :]
TB, OUT_GLB, META = argv[:3]
# optional: poses captured in the game (tools/v2/player/char-closeups.mjs --only poses -> pose_<gun>.json): the
# skinning matrices of the real aim poses, so the shapes are made for exactly what the game shows
POSES = [a for a in argv[3:] if not a.startswith('hang=')]
# hang=<pose_idle.json>: the relaxed standing pose from the game, for the hanging-arm corrective (armHangL/R)
HANG = next((a[5:] for a in argv[3:] if a.startswith('hang=')), None)
DQ_MIX = 0.85
HANG_UP = float(__import__('os').environ.get('RAISED_HANG_UP', '-0.85'))
REGION = 0.26  # meters around the shoulder joint that get corrected (fades out from FADE_IN)
FADE_IN = 0.16
CAP = 0.1
REFINE = 5
log = lambda *a: print('[raised]', *a, flush=True)

rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
ob = bpy.data.objects['LOD0_body']
me = ob.data
T = np.load(TB, allow_pickle=False)
R0, W0, gnames, twin = T['R0'], T['W0'], [str(x) for x in T['names']], T['twin']
restT = {str(n): Matrix(m.tolist()) for n, m in zip(T['bones'], T['restT'])}
SV = np.array([list(v.co) for v in me.vertices])
NS = len(SV)
G = len(gnames)
W = np.zeros((NS, G))
gi = {g.index: gnames.index(g.name) for g in ob.vertex_groups if g.name in gnames}
for v in me.vertices:
    for e in v.groups:
        if e.group in gi:
            W[v.index, gi[e.group]] = e.weight
H = SV[:, 2].max()
pb = rig.pose.bones
arm = rig.data
restA = {b.name: b.matrix_local.copy() for b in arm.bones}


def walk(b):
    yield b
    for c in b.children:
        yield from walk(c)


root = next(b for b in arm.bones if b.parent is None)


def set_tpose():
    for b in walk(root):
        pb[b.name].matrix = restT[b.name]
        bpy.context.view_layer.update()


def aim(n, want):
    b = pb[n]
    bpy.context.view_layer.update()
    h, t = b.head.copy(), b.tail.copy()
    R = (t - h).normalized().rotation_difference(Vector(want).normalized()).to_matrix().to_4x4()
    b.matrix = Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ b.matrix
    bpy.context.view_layer.update()


def bone(n):
    return 'mixamorig:' + n if 'mixamorig:' + n in pb else 'mixamorig' + n


# ---------------------------------------------------------------- skinning like the game (DQ x 0.85 + linear x 0.15)
def quat(Rm):
    q = np.zeros((len(Rm), 4))
    for i, m in enumerate(Rm):
        q[i] = list(Matrix(m.tolist()).to_quaternion())  # w, x, y, z
    return q


def qmul(a, b):
    w1, x1, y1, z1 = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    w2, x2, y2, z2 = b[..., 0], b[..., 1], b[..., 2], b[..., 3]
    return np.stack([w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2, w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
                     w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2], -1)


def skin(D, X, Wv):
    """D: (G,4,4) deform matrices (pose @ bind^-1), X: (N,3) bind positions, Wv: (N,G) weights"""
    lin = np.einsum('ng,gij,nj->ni', Wv, D[:, :3, :3], X) + Wv @ D[:, :3, 3]
    qr = quat(D[:, :3, :3])
    t = D[:, :3, 3]
    qd = 0.5 * qmul(np.concatenate([np.zeros((G, 1)), t], 1), qr)
    piv = qr[np.argmax(Wv, 1)]
    sgn = np.sign(np.einsum('ni,gi->ng', piv, qr))
    sgn[sgn == 0] = 1
    Wq = Wv * sgn
    br = Wq @ qr
    bd = Wq @ qd
    n = np.maximum(np.linalg.norm(br, axis=1, keepdims=True), 1e-9)
    br /= n
    bd /= n
    v = np.concatenate([np.zeros((len(X), 1)), X], 1)
    conj = br * np.array([1, -1, -1, -1])
    rot = qmul(qmul(br, v), conj)[:, 1:]
    tr = 2 * qmul(bd, conj)[:, 1:]
    return DQ_MIX * (rot + tr) + (1 - DQ_MIX) * lin


def deform(rest):
    return np.array([np.array(pb[n].matrix @ rest[n].inverted()) for n in gnames])


# ---------------------------------------------------------------- shapes
E = np.zeros(len(me.edges) * 2, np.int64)
me.edges.foreach_get('vertices', E)
E = E.reshape(-1, 2)
DEG = np.bincount(E.ravel(), minlength=NS).astype(np.float64)


def nmean(X):
    acc = np.zeros_like(X)
    np.add.at(acc, E[:, 0], X[E[:, 1]])
    np.add.at(acc, E[:, 1], X[E[:, 0]])
    return acc / np.maximum(DEG, 1)[:, None]


has = twin >= 0
shapes = {}
C4 = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], float)  # Blender -> glTF axes
key_of = lambda n: ''.join(ch for ch in n if ch.isalnum())


def game_pose(path):
    """captured skinning matrices (glTF mesh space, column-major) -> Blender deform matrices for both binds"""
    J = json.load(open(path))
    J = {key_of(k): np.array(v).reshape(4, 4).T for k, v in J.items()}
    DA_, P = [], {}
    for n in gnames:
        Dg = J.get(key_of(n), np.eye(4))
        Db = np.linalg.inv(C4) @ Dg @ C4
        DA_.append(Db)
        P[n] = Db @ np.array(restA[n])
    DT_ = np.array([P[n] @ np.linalg.inv(np.array(restT[n])) for n in gnames])
    return np.array(DA_), DT_, P


def arm_dirs(P):
    """per side: upper-arm direction as (out along the shoulder line, forward, up), from posed bone heads"""
    head = lambda n: np.array(P[bone(n)])[:3, 3]  # posed armature-space bone matrix: its translation is the head
    line = head('LeftArm') - head('RightArm')
    line /= np.linalg.norm(line)
    out = {}
    for S, k, sx in (('Left', 'L', 1), ('Right', 'R', -1)):
        d = head(S + 'ForeArm') - head(S + 'Arm')
        d /= np.linalg.norm(d)
        o = float(d @ line) * sx
        u = float(d[2])
        out[k] = [o, float(np.sqrt(max(0.0, 1 - o * o - u * u))), u]
    return out


# ---------------------------------------------------------------- delta mush on the target under the arm (Nov 21)
# The T-bound target folds too where the raised arm meets the chest and back (torn flaps, a hollow under the arm in the
# pistol and rifle aims). Under each arm the target is replaced by its delta-mush: the posed surface smoothed, plus
# each vertex's rest detail turned with its bones, so folds and tears relax while the skin keeps its own detail.
DM_ITERS = int(__import__('os').environ.get('RAISED_MUSH', '24'))
DM_R0, DM_R1 = float(__import__('os').environ.get('RAISED_MUSH_R0', '0.10')), float(__import__('os').environ.get('RAISED_MUSH_R1', '0.17'))  # full strength within R0 of the shoulder joint, out by R1


def mush_armpits(tgt, cur, DA):
    base = np.where(np.isfinite(tgt), tgt, cur)
    Y = base.copy()
    Z = SV.copy()
    for _ in range(DM_ITERS):
        Y = 0.5 * Y + 0.5 * nmean(Y)
        Z = 0.5 * Z + 0.5 * nmean(Z)
    M3v = np.einsum('ng,gij->nij', W, DA[:, :3, :3])
    U, _, Vt = np.linalg.svd(M3v)
    mush = Y + np.einsum('nij,nj->ni', U @ Vt, SV - Z)
    m = np.zeros(NS)
    for side in ('Left', 'Right'):
        h = np.array(restA[bone(side + 'Arm')].to_translation())
        d = np.linalg.norm(SV - h, axis=1)
        k = np.clip((DM_R1 - d) / (DM_R1 - DM_R0), 0, 1)
        k = k * k * (3 - 2 * k)
        k[SV[:, 2] > h[2] + 0.03] = 0  # under and around the armpit, not the top of the shoulder
        m = np.maximum(m, k)
    out = base * (1 - m[:, None]) + mush * m[:, None]
    log('mush', 'verts', int((m > 0).sum()), 'moved p95 %.4f m' % float(np.percentile(np.linalg.norm(out - base, axis=1)[m > 0], 95)))
    return np.where(np.isfinite(tgt), out, tgt)


POSE_LIST = [('Side', None), ('Fwd', None)] + [('Game' + str(i), p) for i, p in enumerate(POSES)]
dirs = {}
for pose, src in POSE_LIST:
    if src:
        DA, DT, P = game_pose(src)
    else:
        set_tpose()
        if pose == 'Fwd':
            for S, sx in (('Left', 1), ('Right', -1)):
                aim(bone(S + 'Arm'), (sx * 0.25, -1, 0.05))
                aim(bone(S + 'ForeArm'), (sx * 0.05, -1, 0.05))
        DA = deform(restA)
        DT = deform(restT)
        P = {n: np.array(pb[n].matrix) for n in gnames}
    adir = arm_dirs(P)
    cur = skin(DA, SV, W)
    tgt = np.full_like(cur, np.nan)
    tgt[has] = skin(DT, R0[twin[has]], W0[twin[has]])
    if DM_ITERS > 0:
        tgt = mush_armpits(tgt, cur, DA)
    delta = np.nan_to_num(np.where(has[:, None], tgt - cur, 0.0))
    # a wrong twin (UV duplicate across the body) shows up as a gap of tens of centimeters: treat it as no twin
    good = has & (np.linalg.norm(np.nan_to_num(tgt - cur, nan=9.0), axis=1) < 0.1)
    delta[~good] = 0
    log(pose, 'twins rejected', int((has & ~good).sum()))
    log(pose, 'non-finite skinned verts', int((~np.isfinite(tgt[has])).any(1).sum()), int((~np.isfinite(cur)).any(1).sum()))
    M3 = np.einsum('ng,gij->nij', W, DA[:, :3, :3])
    for side, sx, key in (('Left', 1, 'L'), ('Right', -1, 'R')):
        log(pose, side, 'arm dir (out, fwd, up)', [round(x, 2) for x in adir[key]])
        # Nov 21: -0.5 skipped the pistol's support arm (forward and ~35 deg down) and both rifle arms, so those
        # armpits had no pose-matched shape (torn flaps when aiming); only an arm hanging well down is skipped now
        if src and adir[key][2] < HANG_UP:
            continue  # this arm hangs in that pose: nothing to correct
        dirs['armUp' + pose + key] = [round(x, 4) for x in adir[key]]
        h = np.array(restA[bone(side + 'Arm')].to_translation())
        d = np.linalg.norm(SV - h, axis=1)
        fade = np.clip((REGION - d) / (REGION - FADE_IN), 0, 1)
        fade = fade * fade * (3 - 2 * fade)
        fade[sx * SV[:, 0] < 0.02] = 0
        sel = fade > 0
        D = np.zeros((NS, 3))
        D[sel] = np.linalg.solve(M3[sel], delta[sel][:, :, None])[:, :, 0] * fade[sel, None]
        D = np.nan_to_num(D)
        fill = sel & ~good
        for _ in range(30):
            D[fill] = nmean(D)[fill]
        for _ in range(3):
            D = np.where(sel[:, None], 0.5 * D + 0.5 * nmean(D), 0)
        # refine against the real (dual-quaternion) skinning: the blended linear matrix is only its first guess where
        # the bones of a vertex turn far apart (exactly the balloon), so step the remaining gap back a few times
        for it in range(REFINE):
            gap = np.nan_to_num(tgt - skin(DA, SV + D, W))
            gap[~good] = 0
            step = np.linalg.solve(M3[sel], gap[sel][:, :, None])[:, :, 0] * fade[sel, None]
            D[sel] += np.nan_to_num(step)
            for _ in range(30 if it == REFINE - 1 else 0):
                D[fill] = nmean(D)[fill]
            D = np.where(sel[:, None], 0.75 * D + 0.25 * nmean(D), 0)
        n = np.linalg.norm(D, axis=1)
        big = n > CAP
        D[big] *= (CAP / n[big])[:, None]
        # check in this pose: the corrected scan against the target
        after = skin(DA, SV + D, W)
        ok = sel & good
        e0 = np.linalg.norm(delta[ok], axis=1)
        e1 = np.linalg.norm((tgt - after)[ok], axis=1)
        log(pose, side, 'verts', int(sel.sum()), 'gap to T-bound p95 %.4f -> %.4f m, max %.4f -> %.4f' % (
            np.percentile(e0, 95), np.percentile(e1, 95), e0.max(), e1.max()))
        shapes['armUp' + pose + key] = D

# ---------------------------------------------------------------- relaxed hanging arm (delta-mush shape)
# In the game's relaxed stance the arms hang ~10 degrees further out than in the scan, and the skin behind the armpit
# creases. Target: the scan's own surface detail carried into the pose (delta mush: the posed mesh smoothed, plus each
# vertex's rest detail turned with its bones), limited to the shoulder region. Key armHang<side>, blended in between
# the scan's arm angle and the relaxed one (meta.hang), out again as the arm rises.
hang_meta = {}
if HANG:
    def smooth_mesh(X, it=15):
        Y = X.copy()
        for _ in range(it):
            Y = 0.5 * Y + 0.5 * nmean(Y)
        return Y

    DA, DT, P = game_pose(HANG)
    Pp = skin(DA, SV, W)
    M3 = np.einsum('ng,gij->nij', W, DA[:, :3, :3])
    U, _, Vt = np.linalg.svd(M3)
    Rv = U @ Vt
    tgt = smooth_mesh(Pp) + np.einsum('nij,nj->ni', Rv, SV - smooth_mesh(SV))
    restP = {n: np.array(restA[n]) for n in gnames}
    bind_dirs = arm_dirs(restP)
    hang_dirs = arm_dirs(P)
    for side, sx, key in (('Left', 1, 'L'), ('Right', -1, 'R')):
        h = np.array(restA[bone(side + 'Arm')].to_translation())
        d = np.linalg.norm(SV - h, axis=1)
        fade = np.clip((REGION - d) / (REGION - FADE_IN), 0, 1)
        fade = fade * fade * (3 - 2 * fade)
        fade[sx * SV[:, 0] < 0.02] = 0
        sel = fade > 0
        Dh = np.zeros((NS, 3))
        Dh[sel] = np.linalg.solve(M3[sel], (tgt - Pp)[sel][:, :, None])[:, :, 0] * fade[sel, None]
        Dh = np.nan_to_num(Dh)
        n = np.linalg.norm(Dh, axis=1)
        big = n > 0.03
        Dh[big] *= (0.03 / n[big])[:, None]
        shapes['armHang' + key] = Dh
        e = lambda v: float(np.degrees(np.arccos(np.clip(-v[2], -1, 1))))
        hang_meta[key] = [round(e(bind_dirs[key]), 2), round(e(hang_dirs[key]), 2)]
        log('hang', side, 'verts', int(sel.sum()), 'max %.4f m' % float(n.max()), 'elev scan / relaxed', hang_meta[key])

# ---------------------------------------------------------------- keys on LOD0, nodes back in the T-pose, export
set_tpose()
if not me.shape_keys:
    ob.shape_key_add(name='Basis', from_mix=False)
for k, D in shapes.items():
    sk = me.shape_keys.key_blocks.get(k) or ob.shape_key_add(name=k, from_mix=False)
    sk.data.foreach_set('co', (SV + D).astype(np.float32).ravel())
    sk.value = 0.0  # exported as the default weight: off unless the game's driver turns it on
lods = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('LOD')]
bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True)
for o in lods:
    o.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.gltf(
    filepath=OUT_GLB, export_format='GLB', use_selection=True, export_animations=False, export_skins=True,
    export_all_influences=False, export_morph=True, export_morph_normal=False, export_materials='PLACEHOLDER',
    export_image_format='NONE', export_yup=True, export_tangents=False, export_normals=True,
    export_def_bones=True, export_rest_position_armature=False,
)
bpy.ops.wm.save_mainfile()
meta = json.load(open(META))
meta['raised'] = dirs  # key -> upper-arm direction (out, forward, up) it was made for
if hang_meta:
    meta['hang'] = hang_meta  # side -> [arm elevation in the bind (scan), in the relaxed stance] (degrees)
json.dump(meta, open(META, 'w'), indent=1)
log('wrote', OUT_GLB, sorted(shapes))
