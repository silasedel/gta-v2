# Southline metro, Nov 20: the user's "Subway 1" kit train (Models/Subway/Subway 1 - Long Subway Station Tunnel) as the
# game's subway car pair: full interior (moquette seats, grab poles, hand straps, lit ceiling, rubber floor), sliding
# side doors split into separate leaves per side so they can open on the platform side only.
#   blender -b --disable-autoexec "Models/Subway/Subway 1 - Long Subway Station Tunnel/Subway 1.blend" \
#       --python-exit-code 1 --python tools/v2/metro/convert_s1train.py -- public/assets/metro/s1_train.glb
# Output nodes (glTF, +y up, car length along z):
#   car0 / car1      : one Empty per car, both centered at the origin (car1 sat 24.97 m behind car0 in the kit)
#   cN_m_<material>  : the static body of car N, joined per material
#   cN_door_<k>_<p|n>_<a|b> : door leaf (doorway k sorted by z, side p = +x / n = -x, leaf a = +z half, b = -z half)
# Litter (cans, suitcase) is dropped; heavy parts (straps, underframe, couplers, cab) are decimated.
import bpy, bmesh, sys, re
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]
sc = bpy.context.scene
DROP = re.compile(r'^(Coke|Coffe|BottleWater|Hierro|Maleta|JoinedDecals|WetFloor)')
# interior ad cards carry real-world brands in the kit atlas: dropped (the game adds made-up Southline ads)
DROP_MATS = ('Ads', 'CanTrash', 'Maleta')
# per-material decimation after the join (underframe and cab are seen from a distance or not at all)
DECIMATE = {'BajosExterioresTren': 0.18, 'DriverCabin': 0.35, 'CabezaTren': 0.45, 'PuertaDelantera': 0.5}
GLASS = re.compile(r'^(Ventana|Cristales)')
DOOR = re.compile(r'(Puertas|Pegatinas.*Puertas|Gomas.*Puertas|Marcos.*Puertas|Cristales.*Puertas)Laterales(2?)_LP')
MAIN_LEAF = re.compile(r'^PuertasLaterales(2?)_LP')


def car_of(o):
    p = o.parent
    while p:
        if p.name == 'TrainEmpty':
            return 0
        if p.name == 'TrainEmpty.001':
            return 1
        p = p.parent
    return -1


keep = {}
for o in list(sc.objects):
    if o.type != 'MESH':
        continue
    c = car_of(o)
    if c < 0 or DROP.match(o.name):
        continue
    if o.data.materials and all(m and m.name in DROP_MATS for m in o.data.materials):
        continue
    keep[o.name] = c
for o in list(sc.objects):
    if o.name not in keep:
        bpy.data.objects.remove(o, do_unlink=True)

meshes = [o for o in sc.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.hide_set(False)
    o.hide_viewport = False
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
for o in meshes:
    if o.data.users > 1:
        o.data = o.data.copy()
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def bbox(o):
    vs = [v.co for v in o.data.vertices]
    mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    return mn, mx


# car centers: the middle of each car's two end heads
centers = {}
for c in (0, 1):
    ys = []
    for o in meshes:
        if keep[o.name] == c and o.name.startswith('CabezaTren_LP'):
            mn, mx = bbox(o)
            ys += [mn.y, mx.y]
    centers[c] = (min(ys) + max(ys)) / 2
print('CAR CENTERS', centers)
for o in meshes:
    dy = -centers[keep[o.name]]
    for v in o.data.vertices:
        v.co.y += dy

# opaque bodies: the kit's alpha maps only cut the windows, which are separate glass parts here (RGBA PNGs were 6 MB each)
for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    for l in list(m.node_tree.links):
        if l.to_socket.name == 'Alpha':
            m.node_tree.links.remove(l)
    m.blend_method = 'OPAQUE'
glass = bpy.data.materials.new('S1Glass')
glass.use_nodes = True
bsdf = glass.node_tree.nodes.get('Principled BSDF')
bsdf.inputs['Base Color'].default_value = (0.55, 0.62, 0.62, 1)
bsdf.inputs['Roughness'].default_value = 0.05
bsdf.inputs['Alpha'].default_value = 0.22
glass.blend_method = 'BLEND'
for o in meshes:
    if GLASS.match(o.name):
        o.data.materials.clear()
        o.data.materials.append(glass)

# decimate heavy non-door parts
for o in meshes:
    n = len(o.data.polygons)
    if n > 1200 and not DOOR.search(o.name) and not o.name.startswith('LateralTren'):
        m = o.modifiers.new('dec', 'DECIMATE')
        m.ratio = max(0.22, 1200.0 / n)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier='dec')

# door leaves: accessories join the nearest main leaf of the same half (a / b) in the same car
leaves = {}
for o in meshes:
    m = MAIN_LEAF.match(o.name)
    if m:
        mn, mx = bbox(o)
        leaves[o.name] = dict(o=o, car=keep[o.name], half='b' if m.group(1) else 'a', y=(mn.y + mx.y) / 2, parts=[o])
for o in meshes:
    m = DOOR.search(o.name)
    if not m or MAIN_LEAF.match(o.name):
        continue
    half = 'b' if m.group(2) else 'a'
    mn, mx = bbox(o)
    y = (mn.y + mx.y) / 2
    best = min(
        (L for L in leaves.values() if L['car'] == keep[o.name] and L['half'] == half),
        key=lambda L: abs(L['y'] - y),
    )
    best['parts'].append(o)

door_objs = set()
for c in (0, 1):
    mine = sorted([L for L in leaves.values() if L['car'] == c], key=lambda L: L['y'])
    # doorway index from the pair center (glTF z = -blender y, so sort by -y for increasing z)
    pairs = {}
    for L in mine:
        key = round(L['y'] + (-0.39 if L['half'] == 'a' else 0.39), 1)
        pairs.setdefault(key, []).append(L)
    for k, key in enumerate(sorted(pairs, key=lambda v: -v)):
        for L in pairs[key]:
            bpy.ops.object.select_all(action='DESELECT')
            for p in L['parts']:
                p.select_set(True)
            bpy.context.view_layer.objects.active = L['o']
            bpy.ops.object.join()
            leaf = L['o']
            # split by side: +x (p) and -x (n); glTF z = -blender y, so blender +y half = glTF -z half
            half = 'b' if L['half'] == 'a' else 'a'
            bm = bmesh.new()
            bm.from_mesh(leaf.data)
            neg = [f for f in bm.faces if f.calc_center_median().x < 0]
            neg_me = bpy.data.meshes.new('tmp')
            bm2 = bm.copy()
            bmesh.ops.delete(bm, geom=neg, context='FACES')
            bm.to_mesh(leaf.data)
            pos_faces = [f for f in bm2.faces if f.calc_center_median().x >= 0]
            bmesh.ops.delete(bm2, geom=pos_faces, context='FACES')
            bm2.to_mesh(neg_me)
            bm.free()
            bm2.free()
            leaf.name = f'c{c}_door_{k}_p_{half}'
            other = bpy.data.objects.new(f'c{c}_door_{k}_n_{half}', neg_me)
            for mat in leaf.data.materials:
                other.data.materials.append(mat)
            sc.collection.objects.link(other)
            door_objs.add(leaf.name)
            door_objs.add(other.name)
            keep[leaf.name] = c
            keep[other.name] = c

# join the rest per car per material
meshes = [o for o in sc.objects if o.type == 'MESH']
groups = {}
for o in meshes:
    if o.name in door_objs:
        continue
    if len(o.data.materials) == 0:
        continue
    mat = o.data.materials[0].name if len(o.data.materials) == 1 else '_multi'
    groups.setdefault((keep.get(o.name, 0), mat), []).append(o)
for (c, mat), objs in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    objs[0].name = f'c{c}_m_{mat}'
    if mat in DECIMATE:
        md = objs[0].modifiers.new('dec', 'DECIMATE')
        md.ratio = DECIMATE[mat]
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.modifier_apply(modifier='dec')

# parent under one Empty per car
for c in (0, 1):
    e = bpy.data.objects.new(f'car{c}', None)
    sc.collection.objects.link(e)
    for o in sc.objects:
        if o.type == 'MESH' and o.name.startswith(f'c{c}_'):
            o.parent = e

# textures: 1024 px, except the big body / seat / floor atlases at 2048
BIG = ('LateralTren Color', 'AsientosInteriores Color', 'AsientosInteriores Normal', 'SueloInterior Color')
for img in bpy.data.images:
    try:
        img.pixels[0]  # loads the file (background mode leaves images unloaded)
    except Exception:
        pass
    if not img.size[0]:
        continue
    want = 2048 if any(img.name.startswith(b) for b in BIG) else 1024
    if img.size[0] > want:
        img.scale(want, want)

tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in sc.objects if o.type == 'MESH')
print('TRIS', tris)
for o in sorted([o for o in sc.objects if o.type == 'MESH'], key=lambda o: o.name):
    mn, mx = bbox(o)
    print('OBJ', o.name, len(o.data.polygons), [round(v, 2) for v in mn], [round(v, 2) for v in mx])
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format='GLB',
    export_image_format='JPEG',
    export_jpeg_quality=85,
    export_apply=True,
    export_yup=True,
)
print('WROTE', OUT)
