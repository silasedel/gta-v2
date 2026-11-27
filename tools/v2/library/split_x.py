# Packs that ship several props as one mesh, side by side (Nov 21 inbox: locker.zip = a three-door bank and a single
# locker): split the mesh into its loose parts and group them into props at the empty gaps along X.
#   blender -b -Y --factory-startup --python split_x.py -- in.(fbx|obj|glb) out.blend name1,name2,... [x|y]
# Objects are named in order along the axis (smallest first; x by default, y for packs laid out front to back). Reads mesh data only; never runs anything from the download.
import bpy, bmesh, sys

a = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT, NAMES = a[0], a[1], a[2].split(',')
AX = 1 if len(a) > 3 and a[3] == 'y' else 0
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
low = SRC.lower()
if low.endswith('.obj'):
    bpy.ops.wm.obj_import(filepath=SRC)
elif low.endswith(('.glb', '.gltf')):
    bpy.ops.import_scene.gltf(filepath=SRC)
else:
    bpy.ops.import_scene.fbx(filepath=SRC)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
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
for o in meshes:
    bpy.data.objects.remove(o, do_unlink=True)
bm.faces.ensure_lookup_table()
# loose parts (face islands) with their X extent
seen, parts = set(), []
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
    xs = [v.co[AX] for i in comp for v in bm.faces[i].verts]
    parts.append((min(xs), max(xs), comp))
parts.sort()
# cut at the len(NAMES) - 1 widest gaps between the running X extent and the next part
gaps, hi = [], parts[0][1]
for k in range(1, len(parts)):
    gaps.append((parts[k][0] - hi, k))
    hi = max(hi, parts[k][1])
cuts = sorted(k for g, k in sorted(gaps, reverse=True)[: len(NAMES) - 1])
groups, start = [], 0
for c in cuts + [len(parts)]:
    groups.append([i for p in parts[start:c] for i in p[2]])
    start = c
for name, faces in zip(NAMES, groups):
    keep = set(faces)
    b2 = bm.copy()
    b2.faces.ensure_lookup_table()
    bmesh.ops.delete(b2, geom=[f for f in b2.faces if f.index not in keep], context='FACES')
    me = bpy.data.meshes.new(name)
    b2.to_mesh(me)
    b2.free()
    for m in mats:
        me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    print('SPLITX', name, len(me.polygons))
bpy.ops.wm.save_as_mainfile(filepath=OUT)
