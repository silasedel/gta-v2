# A downloaded weapon (FBX / OBJ / GLB / glTF / DAE) as the .blend that convert.py opens: the file is imported into an
# empty scene and saved as Models/Weapons/<Type N - Description>/<Type N>.blend; its maps go next to it in textures/
# (copied by the caller). Reads mesh data only; never runs anything from the download (blender -b -Y --factory-startup).
#   blender -b -Y --factory-startup --python to_blend.py -- <source file> <out .blend>
import bpy, sys

a = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = a[0], a[1]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
low = SRC.lower()
if low.endswith('.obj'):
    bpy.ops.wm.obj_import(filepath=SRC, use_split_groups=True)  # keep the parts (cylinder, hammer ...)
elif low.endswith(('.glb', '.gltf')):
    bpy.ops.import_scene.gltf(filepath=SRC)
elif low.endswith('.dae'):
    raise SystemExit('Collada: convert to OBJ with assimp first')
else:
    bpy.ops.import_scene.fbx(filepath=SRC)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
bpy.ops.wm.save_as_mainfile(filepath=OUT)
print('TOBLEND', OUT, 'meshes', len(meshes), [o.name for o in meshes][:12])
