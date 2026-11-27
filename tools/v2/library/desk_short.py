# Poly Haven "Metal Office Desk" (CC0, a 2.0 m double-pedestal steel desk) -> a 1.3 m single-pedestal back-office desk:
# the left pedestal's drawers and pencil tray are dropped and its carcass folded into a 5 cm end panel, the knee span
# shortened to 0.75 m, the right pedestal kept as it is; depth 0.66 m, top at 0.75 m. Drawer side stays on Blender -Y (+Z).
#   blender -b -Y --factory-startup --python desk_short.py -- metal_office_desk_1k.gltf out.blend
# Reads mesh data only; never runs anything from the download.
import bpy, sys

a = sys.argv[sys.argv.index('--') + 1:]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=a[0])
for o in list(bpy.context.scene.objects):
    if o.type == 'MESH' and o.name.endswith(('drawer_04', 'drawer_05', 'drawer_06', 'tray_01')):
        bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.update()


def fx(x):
    if x >= 0.5:
        return x
    if x >= -0.5:
        return 0.5 + (x - 0.5) * 0.75
    return -0.25 + (x + 0.5) * 0.1


for o in bpy.context.scene.objects:
    if o.type != 'MESH':
        continue
    me = o.data
    me.transform(o.matrix_world)
    o.matrix_world.identity()
    for v in me.vertices:
        x, y, z = v.co
        v.co = (fx(x) - 0.35, y * 0.72, z * 0.75 / 0.788)
    me.update()
print('DESKSHORT', len(bpy.context.scene.objects))
bpy.ops.wm.save_as_mainfile(filepath=a[1])
