# Everglades nov20: re-wire an alpha-cut leaf map into a converted GLB and re-export (the library oak ships its leaf alpha
# as a separate map that convert_dock.py does not wire).
#   blender -b -Y --factory-startup --python-exit-code 1 --python leaf_alpha.py -- in.glb MATERIAL_REGEX rgba.png out.glb
import bpy, re, sys
a = sys.argv[sys.argv.index('--') + 1:]
SRC, RX, PNG, OUT = a[0], re.compile(a[1], re.I), a[2], a[3]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=SRC)
img = bpy.data.images.load(PNG)
for m in bpy.data.materials:
    if not m.use_nodes or not RX.search(m.name):
        continue
    nt = m.node_tree
    bsdf = next((x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'), None)
    tn = nt.nodes.new('ShaderNodeTexImage')
    tn.image = img
    nt.links.new(tn.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(tn.outputs['Alpha'], bsdf.inputs['Alpha'])
    try:
        m.blend_method = 'CLIP'
    except Exception:
        pass
    try:
        m.surface_render_method = 'DITHERED'
    except Exception:
        pass
    print('ALPHA', m.name)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='AUTO')
print('CONV', OUT)
