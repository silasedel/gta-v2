# The user's iguana download (Models/_Inbox/iguana.zip -> source/iguananew.glb, rigged, one action) -> a static game GLB
# with two LODs for instanced rendering (src/world/wildlife/coast.v2.js animates it in the vertex shader).
#   blender --background --disable-autoexec --factory-startup --python iguana_convert.py -- SRC.glb OUT.glb LENGTH_M FRAME MAXTEX
# FRAME: the action frame whose pose is baked (-1 = rest pose). Output: head toward +Z, feet on y = 0, centered on x/z;
# meshes "lod0" (body + eyes) and "lod1" (body decimated to ~20 %), sharing the materials and textures.
import bpy, bmesh, math, mathutils, sys

a = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT, LENGTH, FRAME, MAXTEX = a[0], a[1], float(a[2]), int(a[3]), int(a[4])
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=SRC)
for o in list(bpy.data.objects):
    if o.type == 'MESH' and not o.data.materials:
        bpy.data.objects.remove(o, do_unlink=True)  # a stray helper sphere
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
sc = bpy.context.scene
if FRAME < 0:
    arm.data.pose_position = 'REST'
else:
    sc.frame_set(FRAME)
dg = bpy.context.evaluated_depsgraph_get()


def baked(name):
    """A new mesh object with the posed (armature-deformed) shape in world space."""
    src = bpy.data.objects[name]
    ev = src.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    me.transform(src.matrix_world)
    ob = bpy.data.objects.new(name + '_baked', me)
    sc.collection.objects.link(ob)
    return ob


body = baked('body')
eye = baked('eye ball')
for o in list(bpy.data.objects):
    if o not in (body, eye):
        bpy.data.objects.remove(o, do_unlink=True)
# head is at -Y in the source: Blender -Y becomes glTF +Z on export (y-up), which is what the game wants
vs = [v.co for o in (body, eye) for v in o.data.vertices]
lo = mathutils.Vector([min(v[i] for v in vs) for i in range(3)])
hi = mathutils.Vector([max(v[i] for v in vs) for i in range(3)])
k = LENGTH / (hi.y - lo.y)
M = mathutils.Matrix.Scale(k, 4) @ mathutils.Matrix.Translation(
    (-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)
)
for o in (body, eye):
    o.data.transform(M)
# lod0 = body + eyes
lod1_me = body.data.copy()
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
eye.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
body.name = 'lod0'
body.data.name = 'lod0'
lod1 = bpy.data.objects.new('lod1', lod1_me)
sc.collection.objects.link(lod1)
bpy.context.view_layer.objects.active = lod1
md = lod1.modifiers.new('d', 'DECIMATE')
md.ratio = 0.2
bpy.ops.object.select_all(action='DESELECT')
lod1.select_set(True)
bpy.ops.object.modifier_apply(modifier='d')
for im in bpy.data.images:
    if im.size[0] and max(im.size) > MAXTEX:
        s = MAXTEX / max(im.size)
        im.scale(max(4, int(im.size[0] * s)), max(4, int(im.size[1] * s)))
for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            n.inputs['Metallic'].default_value = 0.0
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format='GLB',
    export_image_format='JPEG',
    export_jpeg_quality=88,
    export_apply=True,
    export_yup=True,
    export_animations=False,
    export_skins=False,
)
for o in (body, lod1):
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    d = o.dimensions
    print('CONV', o.name, 'tris', tris, 'dims', [round(d.x, 3), round(d.y, 3), round(d.z, 3)])
