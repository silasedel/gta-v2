# The school mission's campus: the user's "School 1" (Models/Schools, a whole campus about 110 x 160 m with 2.6M
# triangles) cut down to the main U-shaped classroom block, its courtyard and the lawn around it (about 74 x 66 m), so
# it fits the reserved Edgewater lot (layout.json setpiece `school`, docs/v2/plan/MISSION_SCHOOL_ABANDONED_CLASSROOM.md).
# Left out: the playground field and everything past the lot, the ground plane under the whole campus, the 85k-triangle
# agapanthus pots, the source's flag (a national flag that is not ours), a 226k-triangle courtyard prop, and the
# low-poly source trees (the game plants its own library trees).
#
#   blender -b -Y --factory-startup --python-exit-code 1 --python school_exterior.py -- \
#       <School 1.glb> <out.glb> <mode: full | lod1 | col> <max triangles> <max texture px>
#
# Output: meters, Y up, origin at the footprint center on the courtyard slab (the main ground level), front (the open
# side of the U, toward the street) along -Z of the model. Never runs scripts from the download (-Y, factory startup).
import bpy, sys, re, math, mathutils

a = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT, MODE = a[0], a[1], a[2]
MAXTRIS = int(a[3])
MAXTEX = int(a[4])

CROP = (47.5, 121.5, 116.5, 182.5)  # source x0, x1, y0, y1 (Blender axes): the U block and a 2.5 m apron
DROP = re.compile(r'Agapanthus|Flag Of|Color A01|Tree|Leaf|Vegetation Blur')
COL_DROP = re.compile(r'Glass|Lam Che')  # louvers and panes: the collider uses the frames around them

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=SRC)
sc = bpy.context.scene

kept = []
for o in list(sc.objects):
    if o.type != 'MESH':
        bpy.data.objects.remove(o, do_unlink=True)
        continue
    cs = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
    cx = sum(c.x for c in cs) / 8
    cy = sum(c.y for c in cs) / 8
    wide = max(c.x for c in cs) - min(c.x for c in cs) > 100
    mats = ' '.join(s.material.name for s in o.material_slots if s.material)
    inside = CROP[0] <= cx <= CROP[1] and CROP[2] <= cy <= CROP[3]
    if wide or not inside or DROP.search(mats + ' ' + o.name):
        bpy.data.objects.remove(o, do_unlink=True)
        continue
    kept.append(o)

# own mesh data with the transforms baked in, one UV set
for o in kept:
    if o.data.users > 1:
        o.data = o.data.copy()
    o.data.transform(o.matrix_world)
    o.matrix_world = mathutils.Matrix.Identity(4)
    while len(o.data.uv_layers) > 1:
        o.data.uv_layers.remove(o.data.uv_layers[-1])

bpy.ops.object.select_all(action='DESELECT')
for o in kept:
    o.select_set(True)
bpy.context.view_layer.objects.active = kept[0]
bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
ob.name = ob.data.name = 'school'

import bmesh

# lawn and paving pieces that run past the block are cut on the crop rectangle (the lot edge is a straight line)
bm = bmesh.new()
bm.from_mesh(ob.data)
for co, no in (
    ((CROP[0], 0, 0), (-1, 0, 0)),
    ((CROP[1], 0, 0), (1, 0, 0)),
    ((0, CROP[2], 0), (0, -1, 0)),
    ((0, CROP[3], 0), (0, 1, 0)),
):
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, clear_outer=True)
bm.to_mesh(ob.data)
bm.free()

if MODE == 'col':
    # the collider: no panes, no materials
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    names = [m.name if m else '' for m in me.materials]
    gone = [f for f in bm.faces if COL_DROP.search(names[f.material_index] if f.material_index < len(names) else '')]
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bm.to_mesh(me)
    bm.free()
    me.materials.clear()

# flat areas merged first, then a collapse down to the budget
md = ob.modifiers.new('p', 'DECIMATE')
md.decimate_type = 'DISSOLVE'
md.angle_limit = math.radians(1.5)
md.delimit = {'UV', 'MATERIAL', 'SEAM'}
bpy.ops.object.modifier_apply(modifier='p')
t = sum(len(p.vertices) - 2 for p in ob.data.polygons)
if t > MAXTRIS:
    md = ob.modifiers.new('c', 'DECIMATE')
    md.ratio = max(0.03, MAXTRIS / t)
    md.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='c')

# origin: plan center of the cropped block, y = 0 on the courtyard slab. The block is fixed, so the offset is a
# constant (the same for every mode: the LOD and the collider line up with the full model)
OFF = mathutils.Vector((84.5, 149.5, -0.15))
ob.data.transform(mathutils.Matrix.Translation(-OFF))

for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    for n in m.node_tree.nodes:
        if n.type != 'BSDF_PRINCIPLED' or n.inputs['Metallic'].links:
            continue
        if n.inputs['Metallic'].default_value > 0.5 and not re.search(r'Alum|Metal', m.name):
            n.inputs['Metallic'].default_value = 0.0
for im in bpy.data.images:
    if im.size[0] == 0:
        continue
    s = max(im.size[0], im.size[1])
    if s > MAXTEX:
        k = MAXTEX / s
        im.scale(max(4, int(im.size[0] * k)), max(4, int(im.size[1] * k)))

vs = [v.co for v in ob.data.vertices]
lo = [min(v[i] for v in vs) for i in range(3)]
hi = [max(v[i] for v in vs) for i in range(3)]
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format='GLB',
    export_image_format='JPEG',
    export_jpeg_quality=85,
    export_apply=True,
    export_yup=True,
    export_texcoords=MODE != 'col',
    export_normals=True,
    export_materials='NONE' if MODE == 'col' else 'EXPORT',
    export_animations=False,
)
tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
print('SCHOOL', MODE, OUT, 'tris', tris, 'lo', [round(x, 2) for x in lo], 'hi', [round(x, 2) for x in hi])
