# Metro turnstiles from the user's two Sketchfab downloads -> public/assets/models/metro/*.glb
#   blender -b --factory-startup --python-exit-code 1 -P tools/v2/metro/turnstiles_build.py -- <perey.fbx> <perey textures dir>
#       <lowpoly.obj> <lowpoly textures dir> <out dir> [<preview dir>]
# Reads meshes + textures only (never runs anything from the downloads).
# Every turnstile GLB, in three.js terms (Y up, meters, origin = cabinet footprint center on the floor):
#   - the cabinet's long side runs along X (the walking direction); unpaid / entry side = +X, paid side = -X
#   - the lane is on the cabinet's +Z side (the barrier arm reaches across it)
#   - node 'rotor': the tripod (hub + 3 arms); its origin is the hub center and its local +Y is the spin axis, so
#     rotor.rotateY(a) turns it; a > 0 swings the arm that blocks the lane toward the paid side (-X). One passage = 120 deg.
#   - node 'reader': the card / ticket reader on the cabinet top at the entry end; 'reader_scan' (empty) = where the
#     card is held; 'status_light' = a small lens with its own material 'status_light' (white emissive; tint it
#     green / red in code)
#   - root extras: { kind, armReach, hubHeight, laneSide: '+z', entrySide: '+x', cabinet: [lenX, h, depthZ] }
import bpy, bmesh, sys, os, math, json
import numpy as np
from mathutils import Vector, Matrix

a = sys.argv[sys.argv.index('--') + 1:]
PEREY, PTEX, LOWPOLY, LTEX, OUT = a[:5]
PREV = a[5] if len(a) > 5 else None
os.makedirs(OUT, exist_ok=True)
log = lambda *x: print('[turn]', *x, flush=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def apply_all():
    for o in bpy.data.objects:
        o.select_set(o.type == 'MESH')
    bpy.context.view_layer.objects.active = [o for o in bpy.data.objects if o.type == 'MESH'][0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def split_loose(o):
    for x in bpy.data.objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.separate(type='LOOSE')
    bpy.ops.object.mode_set(mode='OBJECT')
    return [x for x in bpy.data.objects if x.type == 'MESH']


def bbox(o):
    v = [o.matrix_world @ x.co for x in o.data.vertices]
    return Vector([min(p[i] for p in v) for i in range(3)]), Vector([max(p[i] for p in v) for i in range(3)])


def join(objs, name):
    for x in bpy.data.objects: x.select_set(False)
    for x in objs: x.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name
    return o


def scale_scene(f):
    for o in bpy.data.objects:
        if o.type == 'MESH':
            o.data.transform(Matrix.Scale(f, 4)); o.data.update()


def transform_scene(M):
    for o in bpy.data.objects:
        if o.type == 'MESH':
            o.data.transform(M); o.data.update()


def rotor_frame(o, lane_dir):
    """origin = hub center, local Z = spin axis (signed so +angle swings the lane arm toward -X)."""
    V = np.array([tuple(o.matrix_world @ v.co) for v in o.data.vertices])
    c = V.mean(0); d = np.linalg.norm(V - c, axis=1)
    tips = []
    rem = np.ones(len(V), bool)
    for _ in range(3):
        idx = np.where(rem)[0]; k = idx[np.argmax(d[idx])]
        cl = np.linalg.norm(V - V[k], axis=1) < 0.06
        tips.append(V[cl].mean(0)); rem &= ~(np.linalg.norm(V - V[k], axis=1) < 0.2)
    T = np.array(tips)
    # the three tips form an equilateral triangle around the spin axis: axis = the tip plane's normal through its
    # center; the hub (where the arms meet) = the vertices hugging that axis line
    n = np.cross(T[1] - T[0], T[2] - T[0]); n /= np.linalg.norm(n)
    cc = T.mean(0)
    rel = V - cc; along = rel @ n; perp = np.linalg.norm(rel - np.outer(along, n), axis=1)
    for r in (0.035, 0.06, 0.09, 0.12):
        near = perp < r
        if near.sum() >= 8: break
    hub = cc + n * float(np.median(along[near]))
    U = [(t - hub) / np.linalg.norm(t - hub) for t in T]
    log('rotor tip sides', [round(float(np.linalg.norm(T[i] - T[(i + 1) % 3])), 3) for i in range(3)],
        'arm angle to axis', [round(math.degrees(math.acos(abs(float(u @ n)))), 1) for u in U], 'hub radius used', r)
    # the arm across the lane = the tip furthest along lane_dir
    ti = int(np.argmax(T @ np.array(lane_dir)))
    arm = T[ti] - hub; arm -= n * (arm @ n); arm /= np.linalg.norm(arm)
    if np.cross(n, arm)[0] > 0: n = -n            # +angle moves the lane arm toward -X (the axis sign is free)
    x = arm; y = np.cross(n, x)
    M = Matrix(((x[0], y[0], n[0], hub[0]), (x[1], y[1], n[1], hub[1]), (x[2], y[2], n[2], hub[2]), (0, 0, 0, 1)))
    o.data.transform(M.inverted()); o.matrix_world = M
    reach = float(max(np.linalg.norm(t - hub) for t in T))
    log('rotor hub', [round(float(v), 3) for v in hub], 'axis', [round(float(v), 3) for v in n], 'reach', round(reach, 3),
        'axis tilt from vertical', round(math.degrees(math.acos(abs(n[2]))), 1))
    return hub, n, reach


def principled(name, base=None, color=(0.5, 0.5, 0.5, 1), metal=0.0, rough=0.5, normal=None, rough_img=None,
               metal_img=None, emissive=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; p = nt.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = color
    p.inputs['Metallic'].default_value = metal; p.inputs['Roughness'].default_value = rough
    def img(path, cs):
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(path); n.image.colorspace_settings.name = cs
        return n
    if base:
        t = img(base, 'sRGB'); nt.links.new(t.outputs['Color'], p.inputs['Base Color']); nt.nodes.active = t
    if rough_img:
        t = img(rough_img, 'Non-Color'); nt.links.new(t.outputs['Color'], p.inputs['Roughness'])
    if metal_img:
        t = img(metal_img, 'Non-Color'); nt.links.new(t.outputs['Color'], p.inputs['Metallic'])
    if normal:
        t = img(normal, 'Non-Color'); nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(t.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])
    if emissive:
        p.inputs['Emission Color'].default_value = emissive; p.inputs['Emission Strength'].default_value = 1.0
    return m


def rbox(name, size, loc, rot_y=0.0, mat=None, bevel=0.006):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=bevel, segments=2, affect='EDGES', profile=0.5)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    o.location = loc; o.rotation_euler = (0, rot_y, 0)
    if mat: me.materials.append(mat)
    for p in me.polygons: p.use_smooth = False
    return o


def add_reader(top_z, x_end, y_center, depth):
    """reader on the cabinet top at the entry (+X) end, tilted toward the walker; lens beside it (Blender coords)."""
    body = principled('reader_body', color=(0.035, 0.037, 0.04, 1), metal=0.2, rough=0.35)
    face = principled('reader_face', color=(0.012, 0.013, 0.016, 1), metal=0.0, rough=0.12)
    lens = principled('status_light', color=(0.08, 0.08, 0.08, 1), rough=0.2, emissive=(1, 1, 1, 1))
    w = min(0.17, depth * 0.85)
    rx = x_end - 0.12
    r = rbox('reader', (0.19, w, 0.05), (rx, y_center, top_z + 0.022), rot_y=math.radians(-20), mat=body)
    f = rbox('reader_face', (0.15, w * 0.78, 0.004), (0, 0, 0.026), mat=face, bevel=0.0015)
    f.parent = r
    s = bpy.data.objects.new('reader_scan', None); bpy.context.scene.collection.objects.link(s)
    s.parent = r; s.location = (0, 0, 0.03); s.empty_display_size = 0.05
    L = rbox('status_light', (0.03, w * 0.55, 0.012), (rx + 0.115, y_center, top_z + 0.012), mat=lens, bevel=0.004)
    return r, L


def finish(name, extras, keep=()):
    root = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(root)
    for o in list(bpy.data.objects):
        if o is root or o.parent: continue
        o.parent = root
    root['southline'] = json.dumps(extras)
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True,
                              export_extras=True, export_image_format='WEBP', export_image_quality=86,
                              export_draco_mesh_compression_enable=False, export_materials='EXPORT')
    log('wrote', path, 'tris', tris, 'bytes', os.path.getsize(path))
    if PREV:
        preview(name)
    return tris


def preview(name):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.color_type = 'TEXTURE'; sc.display.shading.light = 'STUDIO'
    sc.display.shading.show_cavity = True
    sc.render.resolution_x = 480; sc.render.resolution_y = 480
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.6
    for nm, ang, el in (('a', -60, 25), ('b', 120, 25), ('c', -10, 60), ('d', 90, 5)):
        t = math.radians(ang); e = math.radians(el)
        cam.location = (4 * math.cos(t) * math.cos(e), 4 * math.sin(t) * math.cos(e), 0.55 + 4 * math.sin(e))
        cam.rotation_euler = (Vector((0, 0, 0.55)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(PREV, '%s_%s.png' % (name, nm)); bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)


# --------------------------------------------------------------------------------------------- Perey (NYC style, green)
def perey():
    reset()
    bpy.ops.import_scene.fbx(filepath=PEREY)
    apply_all()
    parts = split_loose([o for o in bpy.data.objects if o.type == 'MESH'][0])
    rotor = []; frame = []; body = []
    cab_box = bbox(max(parts, key=lambda o: len(o.data.polygons)))   # the cabinet shell: its footprint center = origin
    for o in parts:
        mn, mx = bbox(o); t = len(o.data.polygons)
        if mn.z > 0.5 and mn.y < -0.3: rotor.append(o)                       # hub + arms (reach into the lane)
        elif mx.y < -0.39: frame.append(o)                                    # the hoop frame + panel across the lane
        else: body.append(o)
    body = join(body, 'cabinet'); rot = join(rotor, 'rotor'); fr = join(frame, 'side_frame') if frame else None
    # images: 1K is plenty for a 1 m prop
    import subprocess
    tdir = os.path.abspath(os.path.join(os.path.dirname(__file__), 'out', 'perey_tex')); os.makedirs(tdir, exist_ok=True)
    def small(n, mode):
        dst = os.path.join(tdir, n.replace('.png', '_1k.png'))
        subprocess.run(['sips', '-z', '1024', '1024', os.path.join(PTEX, n), '--out', dst], check=True, capture_output=True)
        return dst
    m = principled('perey_green', base=small('BaseColor.png', 'c'), normal=small('Material_Normal_OpenGL.png', 'n'),
                   rough_img=small('Material_Roughness.png', 'r'), metal_img=small('Metal.png', 'm'))
    for o in [body, rot] + ([fr] if fr else []):
        o.data.materials.clear(); o.data.materials.append(m)
    # three.js frame: walk along X, lane on Blender -Y (= three +Z); origin at the cabinet footprint center
    mn, mx = cab_box
    off = Vector((-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -bbox(body)[0].z))
    transform_scene(Matrix.Translation(off))
    hub, n, reach = rotor_frame(rot, (0, -1, 0))
    mn, mx = cab_box[0] + off, cab_box[1] + off
    r, L = add_reader(mx.z, mx.x, (mn.y + mx.y) / 2, mx.y - mn.y)
    ex = {'kind': 'turnstile', 'model': 'perey', 'armReach': round(reach, 3), 'hubHeight': round(hub[2], 3),
          'laneSide': '+z', 'entrySide': '+x', 'cabinet': [round(mx.x - mn.x, 3), round(mx.z - mn.z, 3), round(mx.y - mn.y, 3)],
          'sideFrame': 'node side_frame = the hoop on the far side of the lane (hide it when another cabinet stands there)'}
    return finish('turnstile_perey', ex)


# --------------------------------------------------------------------------------------------- low-poly modern set
def lowpoly():
    reset()
    bpy.ops.wm.obj_import(filepath=LOWPOLY)
    apply_all()
    scale_scene(0.01)
    parts = split_loose([o for o in bpy.data.objects if o.type == 'MESH'][0])
    groups = {'cab0': [], 'rotor': [], 'cab1': [], 'gate': [], 'post': [], 'rail': []}
    for o in parts:
        mn, mx = bbox(o); c = (mn + mx) / 2; sx = mx.x - mn.x
        if mx.y < 0.0: groups['rail'].append(o)
        elif mn.y > 1.6 and mx.z > 1.0: groups['cab0'].append(o)
        elif mn.y > 1.1 and mn.z > 0.25: groups['rotor'].append(o)
        elif 0.8 < mn.y and mx.z > 1.0 and sx > 0.5: groups['cab1'].append(o)
        elif sx < 0.1 and mx.z > 0.8 and mn.z < 0.1: groups['post'].append(o)
        else: groups['gate'].append(o)
    log('lowpoly groups', {k: len(v) for k, v in groups.items()})
    # materials: brushed steel body (the download's aluminum texture), polished steel tubes, dark glass screen
    alu = os.path.join(LTEX, 'Aluminum_body.jpg'); sign = os.path.join(LTEX, 'wheelchair_sign.jpg')
    M = {'Aluminum_body': principled('steel_body', base=alu, metal=0.85, rough=0.38),
         'metal': principled('steel_tube', color=(0.78, 0.79, 0.8, 1), metal=1.0, rough=0.22),
         'screen': principled('dark_glass', color=(0.02, 0.022, 0.025, 1), metal=0.0, rough=0.08),
         'wheelchair_sign': principled('sign_access', base=sign, metal=0.0, rough=0.5)}
    for o in parts:
        for i, s in enumerate(o.material_slots):
            nm = s.material.name.split('.')[0] if s.material else 'metal'
            o.material_slots[i].material = M.get(nm, M['metal'])
    # the tripod unit: cab0 + rotor, centered on cab0 (the end cabinet, gate and rail are exported by lowpoly_extras)
    for k in ('rail', 'cab1', 'gate', 'post'):
        for o in groups[k]: bpy.data.objects.remove(o)
    cab = join(groups['cab0'], 'cabinet'); rot = join(groups['rotor'], 'rotor')
    mn, mx = bbox(cab)
    off = Matrix.Translation(Vector((-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z)))
    for o in (cab, rot): o.data.transform(off); o.data.update()
    hub, n, reach = rotor_frame(rot, (0, -1, 0))
    mn, mx = bbox(cab)
    add_reader(mx.z, mx.x, (mn.y + mx.y) / 2, mx.y - mn.y)
    ex = {'kind': 'turnstile', 'model': 'lowpoly', 'armReach': round(reach, 3), 'hubHeight': round(hub[2], 3),
          'laneSide': '+z', 'entrySide': '+x', 'cabinet': [round(mx.x - mn.x, 3), round(mx.z - mn.z, 3), round(mx.y - mn.y, 3)]}
    return {'turnstile_modern': finish('turnstile_modern', ex)}


def lowpoly_extras():
    """the end cabinet (no tripod), the accessible swing gate on its post, and the fence rail."""
    out = {}
    for which in ('end', 'gate', 'rail'):
        reset()
        bpy.ops.wm.obj_import(filepath=LOWPOLY)
        apply_all(); scale_scene(0.01)
        parts = split_loose([o for o in bpy.data.objects if o.type == 'MESH'][0])
        alu = os.path.join(LTEX, 'Aluminum_body.jpg'); sign = os.path.join(LTEX, 'wheelchair_sign.jpg')
        M = {'Aluminum_body': principled('steel_body', base=alu, metal=0.85, rough=0.38),
             'metal': principled('steel_tube', color=(0.78, 0.79, 0.8, 1), metal=1.0, rough=0.22),
             'screen': principled('dark_glass', color=(0.02, 0.022, 0.025, 1), metal=0.0, rough=0.08),
             'wheelchair_sign': principled('sign_access', base=sign, metal=0.0, rough=0.5)}
        for o in parts:
            for i, s in enumerate(o.material_slots):
                nm = s.material.name.split('.')[0] if s.material else 'metal'
                o.material_slots[i].material = M.get(nm, M['metal'])
        sel = []; gate = []
        for o in parts:
            mn, mx = bbox(o); sx = mx.x - mn.x
            is_rail = mx.y < 0.0
            is_cab1 = 0.8 < mn.y < 1.2 and mx.z > 1.0 and sx > 0.5
            is_post = sx < 0.1 and mx.z > 0.8 and mn.z < 0.1 and mn.y > 0.5
            is_gate = (not is_rail) and mx.y < 1.0 and not is_post and mn.y < 0.9 and not is_cab1
            if which == 'end' and is_cab1: sel.append(o)
            elif which == 'rail' and is_rail: sel.append(o)
            elif which == 'gate' and (is_post or is_gate):
                sel.append(o); (gate if is_gate else []).append(o)
        for o in parts:
            if o not in sel: bpy.data.objects.remove(o)
        if which == 'gate':
            post = [o for o in sel if o not in gate]
            pm, px = bbox(post[0]) if post else (Vector(), Vector())
            pivot = Vector(((pm.x + px.x) / 2, (pm.y + px.y) / 2, pm.z))   # the source post floats 5 cm: stand it on the floor
            g = join(gate, 'gate'); p = join(post, 'post') if post else None
            for o in [g] + ([p] if p else []): o.data.transform(Matrix.Translation(-pivot)); o.data.update()
            ex = {'kind': 'accessible_gate', 'note': "node 'gate' swings about the post: its origin is on the post axis, "
                  "rotate gate.rotation.y (three.js); closed, the leaf reaches along +Z from the post",
                  'leafLength': round(bbox(g)[1].y - bbox(g)[0].y, 3)}
            # the gate node's origin = post axis on the floor
            out['gate_accessible_modern'] = finish('gate_accessible_modern', ex)
        else:
            o = join(sel, 'cabinet' if which == 'end' else 'rail')
            mn, mx = bbox(o)
            o.data.transform(Matrix.Translation(Vector((-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z)))); o.data.update()
            name = 'turnstile_modern_end' if which == 'end' else 'rail_modern'
            ex = {'kind': name, 'size': [round(mx.x - mn.x, 3), round(mx.z - mn.z, 3), round(mx.y - mn.y, 3)]}
            out[name] = finish(name, ex)
    return out


res = {'turnstile_perey': perey()}
res.update(lowpoly())
res.update(lowpoly_extras())
log('done', json.dumps(res))
