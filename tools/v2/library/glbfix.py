# libswap (Nov 21): patch material fields of a converted GLB in place (no re-export).
#   python3 glbfix.py file.glb '<material name regex or *>' key=value ...
# keys: opaque (alphaMode OPAQUE, base alpha 1), blend=<alpha> (alphaMode BLEND), noemit (emissive 0), rough=<f>, metal=<f>, color=r,g,b (base color factor),
#       emit=r,g,b (emissive factor, no texture: a lamp glass that glows), nospec (drop KHR_materials_specular: FBX
#       exports with specular 2.0 that turn felt and fabric into satin), nomr (drop the metal / roughness map: use with rough=)
import json, re, struct, sys

f, rx, ops = sys.argv[1], sys.argv[2], sys.argv[3:]
b = bytearray(open(f, 'rb').read())
jl = struct.unpack('<I', b[12:16])[0]
j = json.loads(b[20:20 + jl])
for m in j.get('materials', []):
    if rx != '*' and not re.search(rx, m.get('name', '')):
        continue
    pbr = m.setdefault('pbrMetallicRoughness', {})
    for op in ops:
        k, _, v = op.partition('=')
        if k == 'opaque':
            m['alphaMode'] = 'OPAQUE'
            m.pop('alphaCutoff', None)
            c = pbr.get('baseColorFactor', [1, 1, 1, 1])
            pbr['baseColorFactor'] = c[:3] + [1]
        elif k == 'blend':
            m['alphaMode'] = 'BLEND'
            c = pbr.get('baseColorFactor', [1, 1, 1, 1])
            pbr['baseColorFactor'] = c[:3] + [float(v)]
        elif k == 'noemit':
            m.pop('emissiveFactor', None)
            m.pop('emissiveTexture', None)
        elif k == 'nomr':
            pbr.pop('metallicRoughnessTexture', None)
        elif k == 'nospec':
            m.get('extensions', {}).pop('KHR_materials_specular', None)
        elif k == 'emit':
            m.pop('emissiveTexture', None)
            m['emissiveFactor'] = [float(x) for x in v.split(',')]
        elif k == 'rough':
            pbr['roughnessFactor'] = float(v)
        elif k == 'metal':
            pbr['metallicFactor'] = float(v)
        elif k == 'color':
            pbr['baseColorFactor'] = [float(x) for x in v.split(',')] + [pbr.get('baseColorFactor', [1, 1, 1, 1])[3]]
    print('GLBFIX', f.split('/')[-1], m.get('name'), ops)
js = json.dumps(j, separators=(',', ':')).encode()
js += b' ' * ((4 - len(js) % 4) % 4)
rest = b[20 + jl:]
out = b[:12] + struct.pack('<I', len(js)) + b'JSON' + js + rest
out[8:12] = struct.pack('<I', len(out))
open(f, 'wb').write(out)
