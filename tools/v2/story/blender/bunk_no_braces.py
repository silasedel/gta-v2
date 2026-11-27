# Intro v2 prison: the library wall bunk without its under-deck braces (they stood out of the wall at odd angles and one
# seemed to float under the upper bunk); the set builds clean straight brackets in code instead (prison.js bunkBrackets).
#   blender -b -Y --factory-startup --python bunk_no_braces.py -- in.glb out.glb
# Keeps every loose part that reaches above the deck (frame, mattress, blanket, pillow, the wall plates).
import bpy, sys

a = sys.argv[sys.argv.index('--') + 1:]
src, out = a[0], a[1]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=src)
mesh = [o for o in bpy.data.objects if o.type == 'MESH'][0]
bpy.context.view_layer.objects.active = mesh
mesh.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.separate(type='LOOSE')
bpy.ops.object.mode_set(mode='OBJECT')
dropped = 0
for p in [o for o in bpy.data.objects if o.type == 'MESH']:
    top = max((p.matrix_world @ v.co).z for v in p.data.vertices)
    wall = min((p.matrix_world @ v.co).x for v in p.data.vertices) < -0.345 and max(
        (p.matrix_world @ v.co).x for v in p.data.vertices
    ) < -0.34
    if top < 0.3 and not wall:
        bpy.data.objects.remove(p, do_unlink=True)
        dropped += 1
keep = [o for o in bpy.data.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in keep:
    o.select_set(True)
bpy.context.view_layer.objects.active = keep[0]
bpy.ops.object.join()
keep[0].name = 'dock'
bpy.ops.export_scene.gltf(
    filepath=out,
    export_format='GLB',
    export_image_format='JPEG',
    export_jpeg_quality=85,
    export_yup=True,
)
print('BRACES dropped', dropped, 'kept', len(keep))
