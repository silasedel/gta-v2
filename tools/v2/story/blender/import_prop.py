# Intro v2 sets: one of the user's library props -> game GLB in meters (Y up, base at y = 0), through the keys converter.
#   SRC=<file.fbx|.glb|.obj> TEX=<loose maps folder or ''> HEIGHT=<m> | SIZE=<m> \
#   blender -b -Y --factory-startup --python-exit-code 1 --python import_prop.py -- out.glb MAXTEX [MAXTRIS]
# HEIGHT scales the model to that height, SIZE scales its largest side to that length. Loose maps are wired by name
# (color / albedo / basecolor, roughness, normal, metallic); embedded textures are kept when TEX is empty.
# Optional: DROP=<regex> leaves source objects out (a lid, a second copy), PIECES=split keeps one node per source object
# (named like it: a door frame and its leaf) around one shared origin.
# Never runs scripts from the downloads (-Y, factory startup), only reads mesh and image data.
import bpy, os, re, sys

a = sys.argv[sys.argv.index('--') + 1:]
OUT, MAXTEX = a[0], a[1]
MAXTRIS = a[2] if len(a) > 2 else '0'
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
SRC = os.environ['SRC']
low = SRC.lower()
if low.endswith('.obj'):
    bpy.ops.wm.obj_import(filepath=SRC)
elif low.endswith('.dae'):
    bpy.ops.wm.collada_import(filepath=SRC)
elif low.endswith(('.glb', '.gltf')):
    bpy.ops.import_scene.gltf(filepath=SRC)
else:
    bpy.ops.import_scene.fbx(filepath=SRC)

TEX = os.environ.get('TEX') or ''
files = sorted(os.listdir(TEX)) if TEX and os.path.isdir(TEX) else []


def pick(rx, mname):
    ok = [f for f in files if re.search(rx, f, re.I) and not re.search(r'ground|\bao\b|_ao\.|ao\.', f, re.I)]
    key = re.sub(r'[^a-z0-9]', '', (mname or '').lower())
    own = [f for f in ok if key and re.sub(r'[^a-z0-9]', '', f.lower()).startswith(key[:6])]
    if own or ok:
        return os.path.join(TEX, (own or ok)[0])
    return None


for o in [x for x in bpy.data.objects if x.type == 'MESH']:
    if not any(sl.material for sl in o.material_slots):
        m = bpy.data.materials.get('Surface') or bpy.data.materials.new('Surface')
        m.use_nodes = True
        o.data.materials.append(m)
for m in bpy.data.materials:
    if not files or not m.use_nodes:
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
    print('PROPWIRE', m.name, bool(c), bool(r), bool(nm), bool(mt))

# the scale that brings it to HEIGHT (z extent) or SIZE (largest side), on top of the object transforms
bpy.context.view_layer.update()
_drop = re.compile(os.environ['DROP']) if os.environ.get('DROP') else None
vs = [
    o.matrix_world @ v.co
    for o in bpy.data.objects
    if o.type == 'MESH' and not (_drop and _drop.search(o.name))
    for v in o.data.vertices
]
ext = [max(v[i] for v in vs) - min(v[i] for v in vs) for i in range(3)]
if os.environ.get('HEIGHT'):
    scale = float(os.environ['HEIGHT']) / max(ext[2], 1e-6)
else:
    scale = float(os.environ.get('SIZE', '1')) / max(max(ext), 1e-6)
print('PROPSCALE', [round(e, 3) for e in ext], round(scale, 5))
PIECES = os.environ.get('PIECES') or 'join'
DROP = os.environ.get('DROP') or ''
sys.argv = sys.argv[: sys.argv.index('--') + 1] + [OUT, str(scale), MAXTEX, PIECES, DROP, MAXTRIS, 'base']
here = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(here, '..', '..', 'keys', 'blender', 'convert_dock.py')).read())
