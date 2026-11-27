# Floor safe (Nov 21 inbox, safe-model.zip: a rectangular keypad safe): split the FBX into the two pieces the game moves.
#   blender -b -Y --factory-startup --disable-autoexec --python safe_split.py -- in.fbx out.blend
# Pieces (objects):
#   body = the box ('Cube': shell, inner walls, door frame)
#   door = the door slab and everything mounted on it (keypad, its four button rows, the knob, the status LED)
# The door is everything on the front face (its bounding box starts within 15 % of the depth from the front), so a
# repack with other object names still splits right. Reads mesh data only; never runs anything from the download.
import bpy, sys

a = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = a[0], a[1]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.fbx(filepath=SRC)
bpy.context.view_layer.update()
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']


def x_range(o):
    xs = [(o.matrix_world @ v.co).x for v in o.data.vertices]
    return min(xs), max(xs)


# the source has its door on +X: the body is the object reaching furthest back
x0 = min(x_range(o)[0] for o in meshes)
x1 = max(x_range(o)[1] for o in meshes)
front = x1 - (x1 - x0) * 0.15


def piece(o):
    return 'door' if x_range(o)[0] > front else 'body'


for name in ('body', 'door'):
    parts = [o for o in meshes if piece(o) == name]
    for o in parts:
        o.data = o.data.copy()
        o.data.transform(o.matrix_world)
        o.matrix_world.identity()
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = name
    print('SAFESPLIT', name, len(parts), 'objects', len(ob.data.polygons), 'faces')
bpy.ops.wm.save_as_mainfile(filepath=OUT)
