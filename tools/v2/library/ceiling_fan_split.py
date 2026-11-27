# Ceiling fan (Nov 21 inbox, classic-ceiling-fan.zip): split the one-mesh OBJ into the pieces the game animates.
#   blender -b -Y --factory-startup --python ceiling_fan_split.py -- in.obj out.blend
# Pieces (objects, by material and height):
#   blades = the 'Blades' material (turns about the fan axis)
#   chain  = 'Base' faces above the motor housing (hanging chain + hook ring); low ceilings leave it out (flush mount)
#   body   = the rest (motor housing, blade irons, switch cup, 'Light' globe)
# The source is unwelded triangle soup (every face its own island), so pieces are picked per face, then welded
# so the LOD decimation has connected surfaces to collapse. Reads mesh data only; never runs anything from the download.
import bpy, bmesh, sys, math

a = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = a[0], a[1]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.wm.obj_import(filepath=SRC)
src = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
me = src.data
mw = src.matrix_world


def mat_of(p):
    return me.materials[p.material_index].name


# the chain is the thin part on top: its radius is the widest Base face in the top tenth of the height;
# the housing top is the highest Base face more than 2.5x as wide as that
zs = [(mw @ v.co).z for v in me.vertices]
z0, z1 = min(zs), max(zs)
base = [(mw @ p.center, p) for p in me.polygons if mat_of(p) == 'Base']
r_top = max(math.hypot(c.x, c.y) for c, p in base if c.z > z1 - (z1 - z0) * 0.1)
house_top = max(c.z for c, p in base if math.hypot(c.x, c.y) > r_top * 2.5)
print('FANSPLIT chain radius', round(r_top, 5), 'housing top', round(house_top, 5), 'of', round(z0, 5), round(z1, 5))


def piece(p):
    if mat_of(p) == 'Blades':
        return 'blades'
    c = mw @ p.center
    if mat_of(p) == 'Base' and c.z > house_top + (z1 - z0) * 0.004:
        return 'chain'
    return 'body'


for name in ('body', 'chain', 'blades'):
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.transform(mw)
    drop = [f for f in bm.faces if piece(me.polygons[f.index]) != name]
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    m2 = bpy.data.meshes.new(name)
    bm.to_mesh(m2)
    bm.free()
    for m in me.materials:
        m2.materials.append(m)
    ob = bpy.data.objects.new(name, m2)
    bpy.context.scene.collection.objects.link(ob)
    print('FANSPLIT', name, len(m2.polygons))
bpy.data.objects.remove(src, do_unlink=True)
bpy.ops.wm.save_as_mainfile(filepath=OUT)
