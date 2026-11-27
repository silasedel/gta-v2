# The user's second seagull (Models/_Inbox/seagull_nov25/seagull-v1: source/base.fbx, static, wings raised and legs
# down as a gull hangs in the wind or comes in to land, 4-6K maps in textures/) -> a static game GLB
# (public/assets/models/animals/seagull_hover.glb) for the gulls that hover over boats and pilings.
#   blender --background --disable-autoexec --factory-startup --python seagull_hover_convert.py -- SRC.fbx TEXDIR OUT.glb LENGTH_M MAXTEX
# Output: head toward +Z, centered, lowest point (the feet) on y = 0; meshes "lod0" (feet and body decimated) and
# "lod1" (~25 % of that). The FBX points at maps in a folder that is not in the download, so the maps are wired again by
# name from TEXDIR; the feather / wing / body alpha maps are merged into the color maps' alpha here, every map at most
# MAXTEX, written as WebP (as the vegetation GLBs with alpha leaves are; PNG would be ~10 MB a map).
import bpy
import mathutils
import numpy as np
import os
import sys

a = sys.argv[sys.argv.index('--') + 1:]
SRC, TEX, OUT, LENGTH, MAXTEX = a[0], a[1], a[2], float(a[3]), int(a[4])

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.fbx(filepath=SRC)
sc = bpy.context.scene
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
for o in list(bpy.data.objects):
    if o.type != 'MESH':
        bpy.data.objects.remove(o, do_unlink=True)

# material -> (color map, alpha map) in TEXDIR
MAPS = {
    'head': ('HeadColBa.jpg', None),
    'body': ('BodyColV2.jpg', 'bodyAlhpaMapV1.jpg'),
    'wing': ('WingColV2a.jpg', 'WingAlhpaMapV2.jpg'),
    'feeathers': ('FeatherColB.jpg', 'Feathebb.jpg'),
    'eye1': ('GullEyeB.jpg', None),
    'feet1': ('FootCol.jpg', None),
}


def load(name):
    im = bpy.data.images.load(os.path.join(TEX, name), check_existing=True)
    if max(im.size) > MAXTEX:
        s = MAXTEX / max(im.size)
        im.scale(max(4, int(im.size[0] * s)), max(4, int(im.size[1] * s)))
    return im


def merged(col_name, alpha_name):
    """A new RGBA image: the color map with the alpha map's gray in its alpha, both at the color map's size."""
    col = load(col_name)
    al = load(alpha_name)
    w, h = col.size
    if tuple(al.size) != (w, h):
        al.scale(w, h)
    px = np.empty(w * h * 4, dtype=np.float32)
    col.pixels.foreach_get(px)
    pa = np.empty(w * h * 4, dtype=np.float32)
    al.pixels.foreach_get(pa)
    px[3::4] = pa[0::4]
    out = bpy.data.images.new(os.path.splitext(col_name)[0] + '_a', w, h, alpha=True)
    out.pixels.foreach_set(px)
    out.pack()
    return out


for m in bpy.data.materials:
    if m.name not in MAPS or not m.use_nodes:
        continue
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    # the FBX's normal-map nodes drive bump maps as normals: drop them with the old image nodes
    for n in [x for x in nt.nodes if x.type in ('TEX_IMAGE', 'NORMAL_MAP', 'BUMP')]:
        nt.nodes.remove(n)
    col, alpha = MAPS[m.name]
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = merged(col, alpha) if alpha else load(col)
    nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
    if alpha:
        nt.links.new(t.outputs['Alpha'], bsdf.inputs['Alpha'])
        m.surface_render_method = 'DITHERED'
    bsdf.inputs['Metallic'].default_value = 0.0
    bsdf.inputs['Roughness'].default_value = 0.8
    for nm, v in (('Specular IOR Level', 0.3), ('Coat Weight', 0.0), ('Transmission Weight', 0.0)):
        if nm in bsdf.inputs and not bsdf.inputs[nm].links:
            bsdf.inputs[nm].default_value = v


def activate(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def decimate(o, ratio):
    activate(o)
    d = o.modifiers.new('decimate', 'DECIMATE')
    d.ratio = ratio
    bpy.ops.object.modifier_apply(modifier=d.name)


# the feet alone carry ~97K triangles, the body ~9K, the eyes ~1.2K (the feather cards are kept as they are)
for o in meshes:
    if o.name.startswith('feet'):
        decimate(o, 0.02)
    elif o.name.startswith('body'):
        decimate(o, 0.5)
    elif o.name.startswith('eye'):
        decimate(o, 0.3)
for o in meshes:
    activate(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# one mesh, sized and placed: the FBX's head looks toward -Y (glTF +Z after export)
activate(meshes[0])
for o in meshes:
    o.select_set(True)
bpy.ops.object.join()
lod0 = bpy.context.view_layer.objects.active
lod0.name = 'lod0'
lod0.data.name = 'lod0'
vs = [v.co for v in lod0.data.vertices]
lo = mathutils.Vector([min(v[i] for v in vs) for i in range(3)])
hi = mathutils.Vector([max(v[i] for v in vs) for i in range(3)])
# bill to tail: the body is the Y extent
k = LENGTH / (hi.y - lo.y)
M = mathutils.Matrix.Scale(k, 4) @ mathutils.Matrix.Translation(
    (-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)
)
lod0.data.transform(M)
lod1 = lod0.copy()
lod1.data = lod0.data.copy()
lod1.name = 'lod1'
lod1.data.name = 'lod1'
sc.collection.objects.link(lod1)
decimate(lod1, 0.25)

bpy.ops.object.select_all(action='DESELECT')
lod0.select_set(True)
lod1.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format='GLB',
    use_selection=True,
    export_yup=True,
    export_image_format='WEBP',
    export_image_quality=86,
    export_apply=True,
    export_animations=False,
    export_skins=False,
)
for o in (lod0, lod1):
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    d = o.dimensions
    print('CONV', o.name, 'tris', tris, 'dims', [round(d.x, 3), round(d.y, 3), round(d.z, 3)])
