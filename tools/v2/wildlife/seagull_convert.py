# The user's rigged seagull (Models/_Inbox/seagull_nov25/seagull/source/seagull.glb: 20 bones, one 50-frame flap
# action, a 1024 color map) -> public/assets/models/animals/seagull.glb for the game's instanced gulls.
#   blender --background --disable-autoexec --factory-startup --python seagull_convert.py -- SRC.glb OUT.glb LENGTH_M MAXTEX
# Output: one armature ("Seagull", head toward +Z, real size: LENGTH_M from bill to tail), two skinned meshes
# ("lod0" the source mesh, "lod1" decimated to ~25 %), and three actions:
#   flap   the source's wing-beat cycle (renamed from "Animation")
#   perch  standing: wings folded along the body, legs down, the head looking around (made here, the source has no idle)
#   sit    resting on the water or a deck: wings folded, legs tucked as in flight, the head looking around
# The game bakes these actions into a vertex-animation texture at load (src/world/wildlife/gullModel.js).
import bpy
import math
import mathutils
import sys

V = mathutils.Vector
a = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT, LENGTH, MAXTEX = a[0], a[1], float(a[2]), int(a[3])

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=SRC)
sc = bpy.context.scene
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
body = next(o for o in bpy.data.objects if o.type == 'MESH' and o.parent == arm)
# the file also carries a stray icosphere, a cube, a camera and a light
for o in list(bpy.data.objects):
    if o not in (arm, body):
        bpy.data.objects.remove(o, do_unlink=True)


def activate(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


# The "body shape" key is at 1.0 in the file: bake it into the mesh (decimation cannot keep shape keys).
activate(body)
keys = body.data.shape_keys
if keys:
    basis_co = [V(v.co) for v in keys.key_blocks[0].data]
    mixed = [V(c) for c in basis_co]
    for kb in keys.key_blocks[1:]:
        for i, d in enumerate(kb.data):
            mixed[i] += (d.co - basis_co[i]) * kb.value
    body.shape_key_clear()
    for i, v in enumerate(body.data.vertices):
        v.co = mixed[i]
body.name = 'lod0'
body.data.name = 'lod0'

# lod1: the same skinned mesh decimated (collapse keeps the vertex groups, so it follows the same bones)
lod1 = body.copy()
lod1.data = body.data.copy()
lod1.name = 'lod1'
lod1.data.name = 'lod1'
sc.collection.objects.link(lod1)
lod1.parent = arm
activate(lod1)
dec = lod1.modifiers.new('decimate', 'DECIMATE')
dec.ratio = 0.25
while lod1.modifiers[0] != dec:
    bpy.ops.object.modifier_move_up(modifier=dec.name)
bpy.ops.object.modifier_apply(modifier=dec.name)

# ---------------------------------------------------------------- poses
# Bone frame (armature space, before the object turn below): head toward +Y, up +Z, the left wing toward -X.
flap = arm.animation_data.action
flap.name = 'flap'
FLAP_END = int(flap.frame_range[1])


def basis(d, t):
    """Orthonormal 3x3 with columns (trail, dir, dir x trail) from a bone direction and its feather direction."""
    d = V(d).normalized()
    t = V(t)
    t = (t - d * t.dot(d)).normalized()
    z = t.cross(d)
    return mathutils.Matrix((t, d, z)).transposed()


def pose_bone(name, d, trail=None, stretch=1.0):
    """Point a bone along d (armature space). trail: where its trailing edge (the feathers) should face."""
    pb = arm.pose.bones[name]
    rest = pb.bone.matrix_local.to_3x3()
    y_rest = rest.col[1]
    if trail is None:
        rot = y_rest.rotation_difference(V(d).normalized()).to_matrix()
    else:
        # the wing's trailing edge points back (-Y) in the rest pose
        rot = basis(d, trail) @ basis(y_rest, (0, -1, 0)).transposed()
    # the head stays where the (already posed) parent chain puts it
    head = pb.head.copy()
    m = (rot @ rest).to_4x4()
    m.translation = head
    pb.matrix = m
    pb.scale = (1.0, stretch, 1.0)
    bpy.context.view_layer.update()


def mirror(v):
    return (-v[0], v[1], v[2])


def fold_wings():
    """Wings folded flat against the flanks (a Z-fold: humerus back, forearm forward, hand back), the bones along the
    top of the flank so the feathers hang down over it, the primaries rising toward the tail to cross over it."""
    for side, sx in (('L', 1), ('R', -1)):

        def s(v):
            return v if sx > 0 else mirror(v)

        # The bones sit near the trailing edge (most of the wing is in front of them). Forearm: feathers down, its
        # upper side out, along the middle of the flank. Humerus and hand point back, so they are rolled over (feathers
        # up, upper side still out) and run along the back line with the wing hanging down from them; the hand rises
        # toward the tail so the primaries cross over it.
        pose_bone('Wing01.' + side, s((0.1, -0.97, -0.03)), s((0.35, 0, 1)))
        pose_bone('Wing02.' + side, s((-0.02, 1, -0.12)), s((0.25, 0, -1)))
        pose_bone('Wing02.' + side + '.001', s((0.05, -1, 0.16)), s((0.4, 0, 1)), 1.25)
        pose_bone('Wing02.' + side + '.002', s((0.06, -1, 0.1)), s((0.4, 0, 1)))


def stand_legs():
    """Legs straight down under the body, toes forward."""
    for hip, shin, foot, sx in (('Bone.005', 'Bone.008', 'Bone.010', 1), ('Bone.006', 'Bone.007', 'Bone.009', -1)):
        pose_bone(shin, (0.02 * sx, 0.05, -1), None, 1.5)
        pose_bone(foot, (0, 1, -0.1))


def tuck_legs():
    """Legs folded back under the belly (floating, or settled on a deck)."""
    for shin, foot, sx in (('Bone.008', 'Bone.010', 1), ('Bone.007', 'Bone.009', -1)):
        pose_bone(shin, (0.05 * sx, -1, -0.1))
        pose_bone(foot, (0.02 * sx, -1, 0.15))


def head_look(yaw_deg, up=True):
    """Neck raised (perch) or relaxed (sit), the head turned by yaw_deg around the vertical."""
    r = mathutils.Matrix.Rotation(math.radians(yaw_deg), 3, 'Z')
    neck = V((0, 0.75, 0.66)) if up else V((0, 0.85, 0.35))
    pose_bone('Bone.001', r @ neck)
    pose_bone('Bone.002', r @ V((0, 1, -0.12)))


def key_all(frame):
    for pb in arm.pose.bones:
        pb.keyframe_insert('location', frame=frame)
        pb.keyframe_insert('rotation_quaternion', frame=frame)
        pb.keyframe_insert('scale', frame=frame)


# head turns over a 120-frame loop (5 s at 24 fps): look ahead, right, hold, left, hold, ahead
LOOK = ((1, 0), (18, 0), (30, 28), (52, 28), (66, -24), (96, -24), (110, 0), (121, 0))


def make_idle(name, legs_down):
    act = bpy.data.actions.new(name)
    arm.animation_data.action = act
    for frame, yaw in LOOK:
        for pb in arm.pose.bones:
            pb.matrix_basis = mathutils.Matrix.Identity(4)
        bpy.context.view_layer.update()
        fold_wings()
        if legs_down:
            stand_legs()
        else:
            tuck_legs()
        head_look(yaw, legs_down)
        key_all(frame)
    act.use_fake_user = True
    return act


sc.frame_set(1)
arm.animation_data.action = None
for pb in arm.pose.bones:
    pb.rotation_mode = 'QUATERNION'
perch = make_idle('perch', True)
sit = make_idle('sit', False)
flap.use_fake_user = True
# every action on its own NLA track, so the exporter writes all three as separate animations
arm.animation_data.action = None
for act in (flap, perch, sit):
    tr = arm.animation_data.nla_tracks.new()
    tr.name = act.name
    st = tr.strips.new(act.name, int(act.frame_range[0]), act)
    st.name = act.name
for tr in list(arm.animation_data.nla_tracks):
    if tr.name not in ('flap', 'perch', 'sit'):
        arm.animation_data.nla_tracks.remove(tr)

# ---------------------------------------------------------------- size and facing
# bill-to-tail length of the rest mesh -> LENGTH meters; turned 180 deg so the head faces glTF +Z (the game's heading 0)
ys = [v.co.y for v in body.data.vertices]
k = LENGTH / (max(ys) - min(ys))
arm.scale = (k, k, k)
arm.rotation_mode = 'XYZ'
arm.rotation_euler = (0, 0, math.pi)
arm.name = 'Seagull'

# ---------------------------------------------------------------- materials
for im in bpy.data.images:
    if im.size[0] and max(im.size) > MAXTEX:
        s = MAXTEX / max(im.size)
        im.scale(max(4, int(im.size[0] * s)), max(4, int(im.size[1] * s)))
for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    nt = m.node_tree
    for n in nt.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            n.inputs['Metallic'].default_value = 0.0
            n.inputs['Roughness'].default_value = 0.78
            # the specular-tint map adds nothing in the game's shading; only the color map is kept
            sp = n.inputs.get('Specular Tint')
            if sp:
                for ln in list(sp.links):
                    nt.links.remove(ln)
    m.surface_render_method = 'DITHERED'

bpy.ops.object.select_all(action='DESELECT')
for o in (arm, body, lod1):
    o.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format='GLB',
    use_selection=True,
    export_yup=True,
    export_image_format='JPEG',
    export_jpeg_quality=88,
    export_apply=False,
    export_skins=True,
    export_def_bones=False,
    export_morph=False,
    export_animations=True,
    export_animation_mode='NLA_TRACKS',
    export_anim_single_armature=True,
    export_force_sampling=True,
    export_frame_step=1,
)
for o in (body, lod1):
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    print('CONV', o.name, 'tris', tris)
print('CONV scale', round(k, 4), 'actions', [x.name for x in (flap, perch, sit)], 'flap frames', FLAP_END)
