# Before a converter runs on a whole-room library model: clear the startup scene, import SRC, and drop every object
# whose materials all match DROPMAT (the source scene's helpers: untextured light-blocker cubes, empty clock faces).
#   SRC=<file.glb> DROPMAT='<regex>' blender -b -Y --factory-startup --python drop_helpers.py --python <converter> -- ...
import bpy, os, re

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=os.environ['SRC'])
rx = re.compile(os.environ.get('DROPMAT', '^$'))
for o in list(bpy.context.scene.objects):
    if o.type != 'MESH':
        continue
    ms = [s.material.name for s in o.material_slots if s.material]
    if ms and all(rx.search(m) for m in ms):
        print('DROPPED', o.name, ms, [round(d, 2) for d in o.dimensions])
        bpy.data.objects.remove(o, do_unlink=True)
