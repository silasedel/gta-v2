# blender -b --factory-startup -P tools/v2/garage/fuel_canopy.py -- public/assets/models/buildings/gas_station.glb public/assets/models/street/fuel_canopy.glb
# Cut the pump canopy (islands, pumps, roof, lights) out of the library gas station (Models/Gas Stations/Gas Station 1,
# already converted and brand-cleaned as public/assets/models/buildings/gas_station.glb) and center it.
import bpy, bmesh, sys
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a[0])
CX, CZ = 13.9, -3.8  # glTF frame (x, z); Blender y = -z
for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
    bpy.context.view_layer.objects.active = o
    me = o.data
    bm = bmesh.new(); bm.from_mesh(me)
    mats = [m.name if m else '' for m in me.materials]
    kill = []
    for f in bm.faces:
        c = o.matrix_world @ f.calc_center_median()
        gx, gz = c.x, -c.y
        mat = mats[f.material_index] if f.material_index < len(mats) else ''
        if gx < 2.3 or gz > 5.0 or gz < -12.6 or mat in ('Asphalt',):
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    for v in bm.verts:
        w = o.matrix_world @ v.co
        w.x -= CX; w.y -= -CZ
        v.co = o.matrix_world.inverted() @ w
    bm.to_mesh(me); bm.free()
    n = len(me.polygons)
    print('KEPT', o.name, n)
mn = Vector((1e9,)*3); mx = Vector((-1e9,)*3)
for o in bpy.context.scene.objects:
    if o.type != 'MESH': continue
    for v in o.data.vertices:
        w = o.matrix_world @ v.co; mn = Vector(map(min, mn, w)); mx = Vector(map(max, mx, w))
print('BOUNDS', mn, mx)
bpy.ops.export_scene.gltf(filepath=a[1], export_format='GLB', export_image_format='WEBP')
