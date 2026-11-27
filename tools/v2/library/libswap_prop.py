# libswap (Nov 21): one of the user's library props -> game GLB in meters (Y up, base at y = 0, front = three.js +Z),
# like tools/v2/story/blender/import_prop.py plus source-side filters for packs that hold several props:
#   SRC=<file.fbx|.blend|.glb|.obj> TEX=<loose maps folder or ''> HEIGHT=<m> | SIZE=<m> | SCALE=<k> \
#   [KEEP=<regex of object names>] [DROP=<regex>] [BOX="x0,x1,y0,y1"] [ROTZ=<deg>] [METAL=1] [WIRE=<'Part NN' maps folder>] \
#   blender -b -Y --factory-startup --python-exit-code 1 --python libswap_prop.py -- out.glb MAXTEX [MAXTRIS]
# BOX keeps only objects whose bounding-box center lies inside it (source world units, Blender axes).
# ROTZ turns the kept objects about the up axis before export (so their front ends up on Blender -Y = three.js +Z).
# TEXMAT=<regex> wires the TEX maps into matching materials only. EMIT=1 wires an emissive map as well.
# METAL=1 keeps the metallic channel (convert_dock.py zeroes it: right for wood docks, wrong for steel sinks).
# Never runs scripts from the downloads (-Y, factory startup), only reads mesh and image data.
import bpy, os, re, sys, math, mathutils

a = sys.argv[sys.argv.index('--') + 1:]
OUT, MAXTEX = a[0], a[1]
MAXTRIS = a[2] if len(a) > 2 else '0'
SRC = os.environ['SRC']
low = SRC.lower()
if low.endswith('.blend'):
    bpy.ops.wm.open_mainfile(filepath=SRC)
else:
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    if low.endswith('.obj'):
        bpy.ops.wm.obj_import(filepath=SRC)
    elif low.endswith(('.glb', '.gltf')):
        bpy.ops.import_scene.gltf(filepath=SRC)
    else:
        bpy.ops.import_scene.fbx(filepath=SRC)
bpy.context.view_layer.update()
sc = bpy.context.scene
# filters: hidden objects, KEEP / DROP names, BOX centers
keep = re.compile(os.environ['KEEP']) if os.environ.get('KEEP') else None
drop = re.compile(os.environ['DROP']) if os.environ.get('DROP') else None
box = [float(v) for v in os.environ['BOX'].split(',')] if os.environ.get('BOX') else None
for o in list(sc.objects):
    if o.type != 'MESH':
        continue
    bb = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
    cx = sum(v.x for v in bb) / 8
    cy = sum(v.y for v in bb) / 8
    out = (not o.visible_get()) or (keep and not keep.search(o.name)) or (drop and drop.search(o.name))
    if box and not (box[0] <= cx <= box[1] and box[2] <= cy <= box[3]):
        out = True
    if out:
        bpy.data.objects.remove(o, do_unlink=True)
# NOVC=1: drop vertex color layers (FBX bake leftovers: three turns on vertexColors and the interiors' merged meshes,
# which carry no colors, then draw the model black / brown)
if os.environ.get('NOVC'):
    for o in sc.objects:
        if o.type == 'MESH':
            for ca in list(o.data.color_attributes):
                o.data.color_attributes.remove(ca)
rz = float(os.environ.get('ROTZ') or 0)
if rz:
    R = mathutils.Matrix.Rotation(math.radians(rz), 4, 'Z')
    for o in sc.objects:
        if o.type == 'MESH' and o.parent is None:
            o.matrix_world = R @ o.matrix_world
        elif o.type == 'MESH':
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = R @ mw
    bpy.context.view_layer.update()

TEX = os.environ.get('TEX') or ''
files = sorted(os.listdir(TEX)) if TEX and os.path.isdir(TEX) else []


def pick(rx, mname):
    ok = [f for f in files if re.search(rx, f, re.I) and not re.search(r'ground|\bao\b|_ao\.|ao\.', f, re.I)]
    key = re.sub(r'[^a-z0-9]', '', (mname or '').lower())
    own = [f for f in ok if key and re.sub(r'[^a-z0-9]', '', f.lower()).startswith(key[:6])]
    if own or ok:
        return os.path.join(TEX, (own or ok)[0])
    return None


for o in [x for x in sc.objects if x.type == 'MESH']:
    if not any(sl.material for sl in o.material_slots):
        m = bpy.data.materials.get('Surface') or bpy.data.materials.new('Surface')
        m.use_nodes = True
        o.data.materials.append(m)
used = {sl.material for o in sc.objects if o.type == 'MESH' for sl in o.material_slots if sl.material}
# TEXMAT=<regex>: only materials whose name matches get the loose maps (packs where most parts are plain colors)
texmat = re.compile(os.environ['TEXMAT']) if os.environ.get('TEXMAT') else None
for m in used:
    if not files or not m.use_nodes or (texmat and not texmat.search(m.name)):
        continue
    nt = m.node_tree
    bsdf = next((x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf:
        continue
    for name, v in (('Transmission Weight', 0.0), ('Coat Weight', 0.0)):
        if name in bsdf.inputs and not bsdf.inputs[name].links:
            bsdf.inputs[name].default_value = v
    for n in [x for x in nt.nodes if x.type in ('TEX_IMAGE', 'NORMAL_MAP')]:
        nt.nodes.remove(n)

    def img(f, color):
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(f)
        t.image.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
        return t

    c = pick(r'albedo|base.?colou?r|colou?r|diffuse', m.name)
    r = pick(r'rough', m.name)
    nm = pick(r'normal', m.name)
    mt = pick(r'metal', m.name)
    if c:
        nt.links.new(img(c, True).outputs['Color'], bsdf.inputs['Base Color'])
    if r:
        nt.links.new(img(r, False).outputs['Color'], bsdf.inputs['Roughness'])
    if nm:
        q = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(img(nm, False).outputs['Color'], q.inputs['Color'])
        nt.links.new(q.outputs['Normal'], bsdf.inputs['Normal'])
    if mt and not re.search(r'smooth', mt, re.I):
        nt.links.new(img(mt, False).outputs['Color'], bsdf.inputs['Metallic'])
    # EMIT=1: an emissive map too (lit signs), at strength EMIT_K (default 1)
    if os.environ.get('EMIT'):
        e = pick(r'emiss', m.name)
        if e:
            nt.links.new(img(e, True).outputs['Color'], bsdf.inputs['Emission Color'])
            bsdf.inputs['Emission Strength'].default_value = float(os.environ.get('EMIT_K') or 1)
    print('PROPWIRE', m.name, bool(c), bool(r), bool(nm), bool(mt))

# GLASS=<regex of object names>: those objects get one clear glass material (packs that share one atlas for case and glass)
if os.environ.get('GLASS'):
    gx = re.compile(os.environ['GLASS'])
    g = bpy.data.materials.new('Glass')
    g.use_nodes = True
    gb = next(x for x in g.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    gb.inputs['Base Color'].default_value = (0.82, 0.9, 0.92, 1)
    gb.inputs['Roughness'].default_value = 0.05
    gb.inputs['Alpha'].default_value = 0.18
    for o in sc.objects:
        if o.type == 'MESH' and gx.search(o.name):
            o.data = o.data.copy()
            o.data.materials.clear()
            o.data.materials.append(g)
            print('GLASS', o.name)
vs = [o.matrix_world @ v.co for o in sc.objects if o.type == 'MESH' for v in o.data.vertices]
ext = [max(v[i] for v in vs) - min(v[i] for v in vs) for i in range(3)]
if os.environ.get('HEIGHT'):
    scale = float(os.environ['HEIGHT']) / max(ext[2], 1e-6)
elif os.environ.get('SCALE'):
    scale = float(os.environ['SCALE'])
else:
    scale = float(os.environ.get('SIZE', '1')) / max(max(ext), 1e-6)
print('PROPSCALE', [round(e, 3) for e in ext], round(scale, 5))
sys.argv = sys.argv[: sys.argv.index('--') + 1] + [OUT, str(scale), MAXTEX, os.environ.get('PIECES') or 'join', '', MAXTRIS, 'base', os.environ.get('WIRE') or '']
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '..', 'keys', 'blender', 'convert_dock.py')).read()
if os.environ.get('METAL'):
    src = src.replace("n.inputs['Metallic'].default_value = 0.0", 'pass').replace(
        "for l in list(n.inputs['Metallic'].links): m.node_tree.links.remove(l)", 'pass'
    )
exec(src)
