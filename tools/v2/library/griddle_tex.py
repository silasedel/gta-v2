# Flat-top griddle range (Nov 21 inbox: old-flat-top-grill-commercial-burger-griddle.zip): pull its embedded maps out
# of the GLB (the download stays untouched), paint the appliance maker's badge and nameplate out of the oven's color,
# normal and metal / rough maps by cloning the brushed steel beside them, and write loose maps named for
# libswap_prop.py (bigove_* for the oven body, planch_* for the griddle plate; packed metal / rough split).
#   python3 -I griddle_tex.py Old-Grill.glb out_dir
import json, struct, sys, io, os
from PIL import Image, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
b = open(SRC, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]
j = json.loads(b[20:20 + jl])
bin0 = 20 + jl + 8


def image(tex_index):
    im = j['images'][j['textures'][tex_index]['source']]
    bv = j['bufferViews'][im['bufferView']]
    o = bin0 + bv.get('byteOffset', 0)
    return Image.open(io.BytesIO(b[o:o + bv['byteLength']]))


# the two marks on the oven's 1024 px color map (x0, y0, x1, y1): the door nameplate and the small badge
MARKS = [(851, 574, 876, 632), (195, 4, 222, 60)]


def scrub(im):
    im = im.copy()
    k = im.size[0] / 1024
    for x0, y0, x1, y1 in MARKS:
        x0, y0, x1, y1 = [round(v * k) for v in (x0 - 3, y0 - 3, x1 + 3, y1 + 3)]
        w = x1 - x0
        # the steel just left of the mark (right of it when the mark is at the left edge), same rows
        sx = x0 - w - round(4 * k) if x0 - w - 4 * k >= 0 else x1 + round(4 * k)
        patch = im.crop((sx, y0, sx + w, y1))
        # feathered paste: a soft-edged mask so no hard seam shows
        m = Image.new('L', (w, y1 - y0), 0)
        m.paste(255, (round(2 * k), round(2 * k), w - round(2 * k), y1 - y0 - round(2 * k)))
        m = m.filter(ImageFilter.GaussianBlur(max(1, 1.5 * k)))
        im.paste(patch, (x0, y0), m)
    return im


mat = {m['name']: m for m in j['materials']}
for name, key in (('big_oven.001', 'bigove'), ('plancha.001', 'planch')):
    m = mat[name]
    pbr = m['pbrMetallicRoughness']
    col = image(pbr['baseColorTexture']['index']).convert('RGB')
    nor = image(m['normalTexture']['index']).convert('RGB')
    mr = image(pbr['metallicRoughnessTexture']['index']).convert('RGB')
    if key == 'bigove':
        col, nor, mr = scrub(col), scrub(nor), scrub(mr)
    col.save(f'{OUT}/{key}_albedo.png')
    nor.save(f'{OUT}/{key}_normal.png')
    r, g, bb = mr.split()
    g.save(f'{OUT}/{key}_roughness.png')
    bb.save(f'{OUT}/{key}_metallic.png')
    print('GRIDDLETEX', key, col.size, nor.size, mr.size)
