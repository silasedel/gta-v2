# Pose sheet of a rigged person at full bends (Nov 20 overnight, rigging pass): renders LOD0 in Workbench (studio
# light, cavity, so creases and ridges read) for each test pose of tools/v2/npcs/deform_fix.py, one close-up per joint.
#   blender -b --python-exit-code 1 -P tools/v2/npcs/deform_shots.py -- --blend <blend> --out <dir> [--tag before]
# Writes <dir>/<tag>_<pose>.png; tools/v2/npcs/deform_sheet.py assembles before / after sheets.
import bpy, sys, math, os
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
A = {argv[i][2:]: argv[i + 1] for i in range(0, len(argv) - 1, 2) if argv[i].startswith('--')}
bpy.ops.wm.open_mainfile(filepath=A['blend'])
OUT = A['out']
TAG = A.get('tag', 'shot')
os.makedirs(OUT, exist_ok=True)
rig = bpy.data.objects['Armature']
lods = sorted([o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('LOD')], key=lambda o: o.name)
for o in lods[1:]:
    o.hide_render = True
P = lambda n: 'mixamorig:' + n


def update():
    bpy.context.view_layer.update()


def reset():
    for pb in rig.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    update()


def aim(n, want, twist=0.0):
    pb = rig.pose.bones[P(n)]
    update()
    m = pb.matrix.copy()
    head = m.to_translation()
    cur = (pb.tail - pb.head).normalized()
    R = cur.rotation_difference(Vector(want).normalized()).to_matrix().to_4x4()
    if twist:
        R = Matrix.Rotation(math.radians(twist), 4, Vector(want).normalized()) @ R
    pb.matrix = Matrix.Translation(head) @ R @ Matrix.Translation(-head) @ m
    update()


def turn(n, axis, deg):
    pb = rig.pose.bones[P(n)]
    update()
    m = pb.matrix.copy()
    head = m.to_translation()
    pb.matrix = Matrix.Translation(head) @ Matrix.Rotation(math.radians(deg), 4, Vector(axis)) @ Matrix.Translation(-head) @ m
    update()


def bend_dir(base, deg, toward):
    b = Vector(base).normalized()
    t = (Vector(toward) - b * Vector(toward).dot(b)).normalized()
    a = math.radians(deg)
    return b * math.cos(a) + t * math.sin(a)


def head_of(n):
    update()
    return rig.matrix_world @ rig.pose.bones[P(n)].head


# (name, pose function, joint bone to frame, camera direction from the joint, frame size m)
def arm_up():
    aim('LeftArm', (0.25, 0, 1))


def arm_down():
    aim('LeftArm', (0.18, 0.02, -1))


def elbow():
    aim('LeftArm', (0.25, -0.2, -1))
    aim('LeftForeArm', bend_dir((0.25, -0.2, -1), 140, (0, -1, 0.3)))


def wrist():
    aim('LeftHand', bend_dir((1, 0, 0), 70, (0, 0, -1)), twist=80)


def crouch():
    for S, sx in (('Left', 1), ('Right', -1)):
        aim(S + 'UpLeg', (0.25 * sx, -1, 0.15))
        aim(S + 'Leg', bend_dir(Vector((0.25 * sx, -1, 0.15)), 145, (0, 0.2, -1)))
        aim(S + 'Foot', (0, -1, -0.2))


def sit():
    for S, sx in (('Left', 1), ('Right', -1)):
        aim(S + 'UpLeg', (0.08 * sx, -1, 0))
        aim(S + 'Leg', (0.02 * sx, -0.1, -1))
        aim(S + 'Foot', (0, -1, -0.3))


def neck():
    turn('Neck', (1, 0, 0), 20)
    turn('Head', (0, 0, 1), 70)
    turn('Head', (0, 1, 0), 20)


def aim_pose():
    turn('Spine1', (0, 0, 1), -25)
    aim('LeftArm', (0.25, -1, 0.05))
    aim('LeftForeArm', (-0.2, -1, 0.15))
    aim('RightArm', (-0.25, -1, 0.05))
    aim('RightForeArm', (0.2, -1, 0.15))


SHOTS = [
    ('arm_up', arm_up, 'LeftArm', (0.6, -1, 0.15), 0.42),
    ('arm_down', arm_down, 'LeftArm', (0.5, -1, 0.1), 0.36),
    ('elbow', elbow, 'LeftForeArm', (1, -0.5, 0.1), 0.3),
    ('wrist', wrist, 'LeftHand', (0.3, -1, 0.4), 0.24),
    ('crouch_knee', crouch, 'LeftLeg', (0.9, -0.6, 0.15), 0.6),
    ('sit_hip', sit, 'LeftUpLeg', (1, -0.6, 0.3), 0.6),
    ('neck', neck, 'Neck', (0.3, -1, 0.1), 0.3),
    ('aim', aim_pose, 'Spine2', (0.5, -1, 0.3), 0.8),
]

scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
sh = scene.display.shading
sh.light = 'STUDIO'
sh.color_type = 'SINGLE'
sh.single_color = (0.78, 0.72, 0.66)
sh.show_cavity = True
sh.cavity_type = 'BOTH'
sh.show_specular_highlight = True
scene.render.resolution_x = 420
scene.render.resolution_y = 420
scene.render.film_transparent = False
world = bpy.data.worlds.new('w') if not scene.world else scene.world
scene.world = world
cam_data = bpy.data.cameras.new('cam')
cam_data.type = 'ORTHO'
cam = bpy.data.objects.new('cam', cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
only = A.get('only')
for name, fn, joint, cdir, size in SHOTS:
    if only and name not in only.split(','):
        continue
    reset()
    fn()
    c = head_of(joint)
    d = Vector(cdir).normalized()
    cam.location = c + d * 3
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    cam_data.ortho_scale = size * 1.8
    scene.render.filepath = os.path.join(OUT, '%s_%s.png' % (TAG, name))
    bpy.ops.render.render(write_still=True)
reset()
print('[shots] done', TAG)
