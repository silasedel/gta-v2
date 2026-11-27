# Everglades observation tower (Nov 21 inbox: observation-tower.zip, a 258k-tri OBJ with no material file and no color
# maps): scaled to H m, its parts sorted by height into the galvanized steel legs, the wooden shaft and cabin, and the
# corrugated roof, planar-dissolved then decimated to about TRIS triangles, cube-projected UVs in meters, and the repo's
# Poly Haven CC0 sets (public/assets/city/pbr: metal_plate, weathered_planks, corrugated_iron_02, already credited)
# wired as color / normal / roughness. Exported as one GLB with three materials.
#   blender -b -Y --factory-startup --python tower.py -- in.obj pbr_dir out.glb [H=12] [TRIS=20000]
# Reads mesh data only; never runs anything from the download.
import bpy, bmesh, sys, math, os

a = sys.argv[sys.argv.index('--') + 1:]
SRC, PBR, OUT = a[0], a[1], a[2]
H = float(a[3]) if len(a) > 3 else 12.0
TRIS = int(a[4]) if len(a) > 4 else 20000
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.wm.obj_import(filepath=SRC)
obs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in obs:
    o.select_set(True)
bpy.context.view_layer.objects.active = obs[0]
if len(obs) > 1:
    bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me = ob.data
zs = [v.co.z for v in me.vertices]
z0, z1 = min(zs), max(zs)
k = H / (z1 - z0)
xs = [v.co.x for v in me.vertices]
ys = [v.co.y for v in me.vertices]
cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
for v in me.vertices:
    v.co.x = (v.co.x - cx) * k
    v.co.y = (v.co.y - cy) * k
    v.co.z = (v.co.z - z0) * k
me.update()


# materials: steel below the shaft, wood up to the eaves, roof above; the bands from the cross-section width per height
def mat(name, col, nrm, arm, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')

    def img(f, color):
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(os.path.join(PBR, f))
        t.image.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
        return t

    nt.links.new(img(col, True).outputs['Color'], bs.inputs['Base Color'])
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(img(nrm, False).outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bs.inputs['Normal'])
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(img(arm, False).outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], bs.inputs['Roughness'])
    bs.inputs['Metallic'].default_value = metal
    return m


STEEL = mat('galvanized_steel', 'metal_plate_col.jpg', 'metal_plate_nrm.jpg', 'metal_plate_arm.jpg', 0.3)
WOOD = mat('weathered_wood', 'weathered_planks_col.jpg', 'weathered_planks_nrm.jpg', 'weathered_planks_arm.jpg', 0.0)
ROOF = mat('corrugated_roof', 'corrugated_iron_02_col.jpg', 'corrugated_iron_02_nrm.jpg', 'corrugated_iron_02_arm.jpg', 0.6)
me.materials.clear()
for m in (STEEL, WOOD, ROOF):
    me.materials.append(m)
# band heights read off the model (steel lattice legs to ~27 % of the height, the clad shaft and cabin to
# the eaves at ~80 %, the roof above)
LEGS, EAVES = float(os.environ.get('LEGS', 0.27)), float(os.environ.get('EAVES', 0.8))
bm = bmesh.new()
bm.from_mesh(me)
for f in bm.faces:
    z = f.calc_center_median().z / H
    f.material_index = 0 if z < LEGS else (1 if z < EAVES else 2)
bm.to_mesh(me)
bm.free()
t0 = sum(len(p.vertices) - 2 for p in me.polygons)
# reduce: weld, planar dissolve (flat boards and panels), then collapse to the target
bm = bmesh.new()
bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1.5), verts=bm.verts, edges=bm.edges,
                         delimit={'MATERIAL'})
bmesh.ops.triangulate(bm, faces=bm.faces)
bm.to_mesh(me)
bm.free()
t1 = len(me.polygons)
if t1 > TRIS:
    md = ob.modifiers.new('d', 'DECIMATE')
    md.ratio = TRIS / t1
    md.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='d')
t2 = sum(len(p.vertices) - 2 for p in me.polygons)
# UVs: cube projection, 1 UV unit = 1.5 m (plank boards and plate panels at a believable size)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.cube_project(cube_size=1.5, scale_to_bounds=False, correct_aspect=True)
bpy.ops.object.mode_set(mode='OBJECT')
ob.name = me.name = 'tower'
for im in bpy.data.images:
    if im.size[0] > 1024:
        im.scale(1024, 1024)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=85,
                          export_yup=True, export_materials='EXPORT', export_animations=False)
print('TOWER', OUT, 'tris', t0, '->', t1, 'planar ->', t2, 'height', H)
