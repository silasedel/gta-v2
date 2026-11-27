# blender -b --disable-autoexec --python-exit-code 1 -P tools/v2/metro/tvm_convert.py -- <fbx> <tex dir> <out.glb>
# Blender (headless, scripts off): FBX -> GLB with the PBR maps of the train ticket machine
import bpy, sys, os
argv = sys.argv[sys.argv.index('--') + 1:]
fbx, tex, out = argv
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=fbx)
def img(n, color):
    i = bpy.data.images.load(os.path.join(tex, n + '.png'))
    if not color:
        i.colorspace_settings.name = 'Non-Color'
    return i
mat = bpy.data.materials.new('TicketMachine')
mat.use_nodes = True
nt = mat.node_tree
bsdf = nt.nodes.get('Principled BSDF')
def tnode(n, color):
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = img(n, color)
    return t
b = tnode('B', True); nt.links.new(b.outputs['Color'], bsdf.inputs['Base Color'])
m = tnode('M', False); nt.links.new(m.outputs['Color'], bsdf.inputs['Metallic'])
r = tnode('R', False); nt.links.new(r.outputs['Color'], bsdf.inputs['Roughness'])
n = tnode('N', False)
nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(n.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
e = tnode('E', True)
ein = bsdf.inputs.get('Emission Color') or bsdf.inputs.get('Emission')
nt.links.new(e.outputs['Color'], ein)
if bsdf.inputs.get('Emission Strength'):
    bsdf.inputs['Emission Strength'].default_value = 1.0
for o in bpy.data.objects:
    if o.type == 'MESH':
        o.data.materials.clear()
        o.data.materials.append(mat)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='AUTO', export_apply=True)
for o in bpy.data.objects:
    if o.type == 'MESH':
        print('[tvm] mesh', o.name, [round(v, 3) for v in o.dimensions], len(o.data.polygons))
