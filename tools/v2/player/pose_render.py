# Offline check of a hero GLB in a pose captured from the game (Nov 20): skins the full-detail body exactly like the
# game (dual quaternions x 0.85 + linear x 0.15, src/player/dqSkinning.js) with the skinning matrices the game used
# (tools/v2/player/char-closeups.mjs --only poses -> pose_<name>.json), optional morph weights, and renders workbench
# close-ups of both armpits (back, back-side, side, front). No browser needed for mesh iterations.
#   blender -b --disable-autoexec --python-exit-code 1 -P tools/v2/player/pose_render.py -- <glb> <pose.json> <out prefix>
#     [key=weight ...]
import json
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1 :]
GLB, POSE, OUT = argv[:3]
KEYS = dict((a.split('=')[0], float(a.split('=')[1])) for a in argv[3:])
DQ_MIX = 0.85
C4 = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], float)
key_of = lambda n: ''.join(ch for ch in n if ch.isalnum())

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB)
ob = next(o for o in bpy.data.objects if o.type == 'MESH' and 'LOD0' in o.name)
me = ob.data
X = np.array([list(v.co) for v in me.vertices])
if me.shape_keys:
    base = np.array([list(v.co) for v in me.shape_keys.key_blocks[0].data])
    X = base.copy()
    for kb in me.shape_keys.key_blocks[1:]:
        w = KEYS.get(kb.name, 0.0)
        if w:
            X += w * (np.array([list(v.co) for v in kb.data]) - base)
names = [g.name for g in ob.vertex_groups]
W = np.zeros((len(X), len(names)))
for v in me.vertices:
    for e in v.groups:
        W[v.index, e.group] = e.weight
J = {key_of(k): np.array(v).reshape(4, 4).T for k, v in json.load(open(POSE)).items()}
D = np.array([np.linalg.inv(C4) @ J.get(key_of(n), np.eye(4)) @ C4 for n in names])


def qmul(a, b):
    w1, x1, y1, z1 = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    w2, x2, y2, z2 = b[..., 0], b[..., 1], b[..., 2], b[..., 3]
    return np.stack([w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2, w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
                     w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2], -1)


def skin(D, X, Wv):
    G = len(D)
    lin = np.einsum('ng,gij,nj->ni', Wv, D[:, :3, :3], X) + Wv @ D[:, :3, 3]
    qr = np.array([list(Matrix(m[:3, :3].tolist()).to_quaternion()) for m in D])
    qd = 0.5 * qmul(np.concatenate([np.zeros((G, 1)), D[:, :3, 3]], 1), qr)
    sgn = np.sign(np.einsum('ni,gi->ng', qr[np.argmax(Wv, 1)], qr))
    sgn[sgn == 0] = 1
    br = (Wv * sgn) @ qr
    bd = (Wv * sgn) @ qd
    n = np.maximum(np.linalg.norm(br, axis=1, keepdims=True), 1e-9)
    br, bd = br / n, bd / n
    conj = br * np.array([1, -1, -1, -1])
    v = np.concatenate([np.zeros((len(X), 1)), X], 1)
    rot = qmul(qmul(br, v), conj)[:, 1:]
    tr = 2 * qmul(bd, conj)[:, 1:]
    return DQ_MIX * (rot + tr) + (1 - DQ_MIX) * lin


P = skin(D, X, W)
for o in list(bpy.data.objects):
    if o != ob:
        bpy.data.objects.remove(o, do_unlink=True)
ob.modifiers.clear()
ob.parent = None
ob.matrix_world = Matrix.Identity(4)
if me.shape_keys:
    ob.shape_key_clear()
me.vertices.foreach_set('co', P.astype(np.float32).ravel())
me.update()
np.save(OUT + '_posed.npy', P)

# cameras around each armpit (character faces -Y): the arm joint is the lateral end of the shoulder line
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'
sc.display.shading.color_type = 'SINGLE'
sc.display.shading.show_cavity = True
sc.render.resolution_x = sc.render.resolution_y = 520
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
sc.collection.objects.link(cam)
sc.camera = cam
cam.data.lens = 50
H = P[:, 2].max()
for side, sx in (('L', 1), ('R', -1)):
    band = (P[:, 2] > 0.7 * H) & (P[:, 2] < 0.82 * H)
    x = P[band, 0]
    ax = sx * np.percentile(sx * x, 90) * 0.8
    tgt = Vector((ax, 0.0, 0.76 * H))
    for name, off in (('back', (0.15 * sx, 0.75, 0.05)), ('backside', (0.55 * sx, 0.55, 0.05)),
                      ('side', (0.75 * sx, -0.05, 0.0)), ('front', (0.3 * sx, -0.75, 0.0))):
        cam.location = tgt + Vector(off)
        cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = '%s_%s_%s.png' % (OUT, side, name)
        bpy.ops.render.render(write_still=True)
print('[pose_render] done', OUT, flush=True)
