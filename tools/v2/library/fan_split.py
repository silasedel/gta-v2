# Ceiling fans other than the classic one (Nov 21 inbox: tropical-ceiling-fan, old-ceiling-fan): split into 'body' and
# 'blades' objects the game can turn, by loose parts. A part whose farthest point from the fan axis is past FRAC of the
# blade tip radius is a blade (blade irons and roots included), the rest is the body (canopy, rod, motor, light).
#   blender -b -Y --factory-startup --python fan_split.py -- in.(fbx|obj|glb) out.blend [FRAC=0.45]
# Up is the source's thin axis (the fan's height). Reads mesh data only; never runs anything from the download.
import bpy, bmesh, sys, math

a = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = a[0], a[1]
FRAC = float(a[2]) if len(a) > 2 else 0.45
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
low = SRC.lower()
if low.endswith('.obj'):
    bpy.ops.wm.obj_import(filepath=SRC)
elif low.endswith(('.glb', '.gltf')):
    bpy.ops.import_scene.gltf(filepath=SRC)
else:
    bpy.ops.import_scene.fbx(filepath=SRC)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH' and len(o.data.polygons)]
bm = bmesh.new()
mats = []
for o in meshes:
    me = o.data.copy()
    me.transform(o.matrix_world)
    loc = []
    for s in o.material_slots:
        if s.material not in mats:
            mats.append(s.material)
        loc.append(mats.index(s.material))
    n0 = len(bm.faces)
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    for fi in range(n0, len(bm.faces)):
        f = bm.faces[fi]
        f.material_index = loc[min(f.material_index, len(loc) - 1)] if loc else 0
for o in list(bpy.context.scene.objects):
    bpy.data.objects.remove(o, do_unlink=True)
# weld coincident vertices (exports often split every face) so islands are whole parts
size = max(max(v.co[i] for v in bm.verts) - min(v.co[i] for v in bm.verts) for i in range(3))
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=size * 1e-5)
bm.faces.ensure_lookup_table()
# the axis: the thin (height) direction through the bounding-box center
ext = [max(v.co[i] for v in bm.verts) - min(v.co[i] for v in bm.verts) for i in range(3)]
up = ext.index(min(ext))
hz = [i for i in range(3) if i != up]
cen = [(max(v.co[i] for v in bm.verts) + min(v.co[i] for v in bm.verts)) / 2 for i in range(3)]
rad = lambda co: math.hypot(co[hz[0]] - cen[hz[0]], co[hz[1]] - cen[hz[1]])
rmax = max(rad(v.co) for v in bm.verts)
seen, blades = set(), set()
for f in bm.faces:
    if f.index in seen:
        continue
    st, comp = [f], []
    seen.add(f.index)
    while st:
        g = st.pop()
        comp.append(g.index)
        for e in g.edges:
            for h in e.link_faces:
                if h.index not in seen:
                    seen.add(h.index)
                    st.append(h)
    if max(rad(v.co) for i in comp for v in bm.faces[i].verts) > FRAC * rmax:
        blades.update(comp)
for name, keep in (('body', lambda i: i not in blades), ('blades', lambda i: i in blades)):
    b2 = bm.copy()
    b2.faces.ensure_lookup_table()
    bmesh.ops.delete(b2, geom=[f for f in b2.faces if not keep(f.index)], context='FACES')
    me = bpy.data.meshes.new(name)
    b2.to_mesh(me)
    b2.free()
    for m in mats:
        me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    print('FANSPLIT', name, len(me.polygons), 'up axis', 'xyz'[up], 'tip radius', round(rmax, 4))
bpy.ops.wm.save_as_mainfile(filepath=OUT)
