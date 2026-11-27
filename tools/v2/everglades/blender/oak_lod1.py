# Everglades nov20: mid-distance LOD of the live oak: bark decimated, leaf cards thinned (every other card removed,
# the rest scaled up 1.35 about their own center so the crown keeps its mass). Plain decimation collapsed the cards.
#   blender -b -Y --factory-startup --python-exit-code 1 --python oak_lod1.py -- in.glb out.glb
import bpy, bmesh, sys, random
a = sys.argv[sys.argv.index('--') + 1:]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=a[0])
random.seed(7)
for o in [x for x in bpy.data.objects if x.type == 'MESH']:
    bpy.context.view_layer.objects.active = o
    bm = bmesh.new()
    bm.from_mesh(o.data)
    leafIdx = [i for i, m in enumerate(o.data.materials) if m and 'leaf' in m.name.lower()]
    # leaf cards = linked islands with the leaf material
    bm.faces.ensure_lookup_table()
    seen = set()
    kill = []
    for f in bm.faces:
        if f.index in seen or f.material_index not in leafIdx:
            continue
        isl, stack = [], [f]
        seen.add(f.index)
        while stack:
            g = stack.pop()
            isl.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen and h.material_index in leafIdx:
                        seen.add(h.index)
                        stack.append(h)
        if random.random() < 0.5:
            kill.extend(isl)
        else:
            vs = {v for g in isl for v in g.verts}
            c = sum((v.co for v in vs), vs.__iter__().__next__().co * 0) / len(vs)
            for v in vs:
                v.co = c + (v.co - c) * 1.35
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    # bark: collapse
    bark = [f for f in bm.faces if f.material_index not in leafIdx]
    bm.to_mesh(o.data)
    bm.free()
    mod = o.modifiers.new('dec', 'DECIMATE')
    mod.ratio = 0.3
    mod.use_collapse_triangulate = True
    # keep leaves intact: vertex group of bark only
    vg = o.vertex_groups.new(name='bark')
    idx = [v for p in o.data.polygons if p.material_index not in leafIdx for v in p.vertices]
    vg.add(list(set(idx)), 1.0, 'REPLACE')
    mod.vertex_group = 'bark'
    bpy.ops.object.modifier_apply(modifier='dec')
    print('LOD1', o.name, len(o.data.polygons))
bpy.ops.export_scene.gltf(filepath=a[1], export_format='GLB')
