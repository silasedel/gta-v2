# Police station flagpole (Nov 21 inbox: world-war-2-usa-flag-animation.zip): the pole and the skinned flag with its
# waving clip, scaled so the pole stands 11 m, the flag's map swapped for the 50-star flag (us_flag.py), exported as a
# GLB with the skin and the animation (the game plays it with an AnimationMixer: gameplay/police/civic.js).
#   blender -b -Y --factory-startup --python flagpole.py -- in.fbx flag.png out.glb [height]
# Reads mesh / animation data only; never runs anything from the download.
import bpy, sys, mathutils

a = sys.argv[sys.argv.index('--') + 1:]
SRC, FLAG, OUT = a[0], a[1], a[2]
HEIGHT = float(a[3]) if len(a) > 3 else 11.0
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.fbx(filepath=SRC)
sc = bpy.context.scene
pole = next(o for o in sc.objects if o.type == 'MESH' and 'pole' in o.name.lower())
k = HEIGHT / pole.dimensions.z
# scale every top-level object about the pole's foot
bpy.context.view_layer.update()
foot = pole.matrix_world.translation.copy()
vs = [pole.matrix_world @ v.co for v in pole.data.vertices]
foot.z = min(v.z for v in vs)
foot.x = sum(v.x for v in vs) / len(vs)
foot.y = sum(v.y for v in vs) / len(vs)
# a root empty carries the scale (and moves the pole's foot to the origin): the objects' own (animated) transforms stay
# in its space, so the waving clip scales with it
root = bpy.data.objects.new('flagpole_root', None)
sc.collection.objects.link(root)
root.scale = (k, k, k)
root.location = -foot * k
for o in list(sc.objects):
    if o is not root and o.parent is None:
        o.parent = root
img = bpy.data.images.load(FLAG)
for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    for n in m.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image and 'flag' in (n.image.name + n.image.filepath).lower():
            n.image = img
            print('FLAGMAP', m.name)
for im in bpy.data.images:
    if im.size[0] > 1024:
        s = 1024 / im.size[0]
        im.scale(1024, max(4, int(im.size[1] * s)))
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='JPEG', export_animations=True,
                          export_skins=True, export_yup=True, export_apply=False)
print('FLAGPOLE', OUT, 'scale', round(k, 4), 'pole', round(pole.dimensions.z * 1, 2))
