#!/usr/bin/env python3
# Strip-mall kit textures (Nov 21): bakes the shared surfaces of src/world/stripmall/kit.js from the user's texture
# library (Models/Textures) into public/assets/textures/stripmall/.
#   stucco_col.jpg  2048x1024 = 8 m x 4 m of one floor of wall: sun-faded beige stucco (Plaster 1 detail), rain streaks
#                   hanging from the top (Concrete 1 panels), splash dirt at the foot, a few chipped spots. Tiles in u.
#   stucco_nrm.jpg  same mapping, Plaster 1 normal (GL) tiled 4 x 2 (one swirl tile per 2 m), flattened to read as sand
#                   finish stucco
#   soffit_col.jpg  1024x1024 = 4 m x 4 m: dirty poured concrete (Concrete 3) with water stains (Concrete 1)
#   tile_col.jpg / tile_nrm.jpg  terracotta barrel tile courses (Roof 1 clay tile, recolored from its red to a sun-faded
#                   Florida terracotta, black gaps lifted), 24 columns x 8 courses per texture
#   python3 tools/v2/strip/build_textures.py
import os
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
LIB = os.path.join(ROOT, 'Models', 'Textures')
OUT = os.path.join(ROOT, 'public', 'assets', 'textures', 'stripmall')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(21)

PLASTER = os.path.join(LIB, 'Plaster 1 - Light Gray Swirled Plaster PBR')
DIRTY = os.path.join(LIB, 'Concrete 1 - Dirty Leaking Concrete Wall Panel With Rain Streaks', 'textures')
CONC = os.path.join(LIB, 'Concrete 3 - Gray Poured Concrete PBR')
TILE = os.path.join(LIB, 'Roof 1 - Clay Roof Tile Pieces Hip And Gable (cm source)', 'textures')


def load(p, size=None, mode='RGB'):
    im = Image.open(p).convert(mode)
    if size:
        im = im.resize(size, Image.LANCZOS)
    return np.asarray(im, dtype=np.float32) / 255.0


def save(a, name, q=90):
    a = np.clip(a * 255.0 + 0.5, 0, 255).astype(np.uint8)
    Image.fromarray(a).save(os.path.join(OUT, name), quality=q)
    print('wrote', name, a.shape)


def tile_noise(h, w, cells, seed, octaves=4):
    # periodic value noise (wraps in both axes)
    r = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        cy, cx = cells[0] * 2 ** o, cells[1] * 2 ** o
        g = r.random((cy, cx)).astype(np.float32)
        g = np.concatenate([g, g[:1]], 0)
        g = np.concatenate([g, g[:, :1]], 1)
        im = Image.fromarray((g * 255).astype(np.uint8)).resize((w + w // cx, h + h // cy), Image.BICUBIC)
        a = np.asarray(im, np.float32)[:h, :w] / 255.0
        out += a * amp
        tot += amp
        amp *= 0.5
    return out / tot


# ------------------------------------------------------------------ stucco (8 m x 4 m per texture)
W, H = 2048, 1024
pl = load(os.path.join(PLASTER, 'Plaster Color.jpg'), (512, 512), 'L')  # one 2 m swirl tile
detail = np.tile(pl, (2, 4))  # 1024 x 2048
detail = (detail - detail.mean()) * 0.35 + 1.0  # low-contrast trowel marks
base = np.array([0.83, 0.76, 0.62], np.float32)  # sun-faded beige
fade = tile_noise(H, W, (2, 4), 3)  # large sun-fade blotches
col = base[None, None, :] * detail[..., None] * (0.92 + 0.16 * fade[..., None])
# a warmer cast near the top (sheltered), paler mid-wall
yy = np.linspace(0, 1, H, dtype=np.float32)[:, None]  # 0 = top of the floor
col *= (1.0 - 0.04 * np.exp(-yy * 6))[..., None]
# rain streaks (procedural, periodic in u): thin vertical runs of grime hanging from the top of the floor, grouped in
# patches (under the coping, beside openings), each run with its own length; Concrete 1 adds its grainy texture
dc = load(os.path.join(DIRTY, 'Dirty Concrete 1 Color.jpeg'), (2048, 2048), 'L')[:1024, :]
dc = dc / max(1e-3, np.percentile(dc, 85))
fine = tile_noise(1, W, (1, 192), 31, 2)[0]  # ~4-10 cm runs
mid = tile_noise(1, W, (1, 64), 32, 2)[0]
patch = np.clip((tile_noise(1, W, (1, 10), 33, 2)[0] - 0.3) * 2.6, 0, 1)  # Nov 21 polish: ~2x the stained width
runs = np.clip((fine - 0.33) * 2.4, 0, 1) * (0.55 + 0.45 * mid) * patch
runs = np.asarray(Image.fromarray((np.tile(runs, (4, 1)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.5)), np.float32)[1] / 255
length = 0.2 + 1.3 * tile_noise(1, W, (1, 96), 34, 2)[0] ** 1.6  # fraction of the floor height
rag = tile_noise(H, W, (16, 256), 35, 2)
yv = np.broadcast_to(yy, (H, W))
fall = np.exp(-np.maximum(0, yv - 0.02) / (length[None, :] * 0.6)) * (0.75 + 0.5 * rag)
sk = np.clip(runs[None, :] * fall, 0, 1)
grain = np.clip(1.0 - dc, 0, 0.6)
dark = np.clip(sk * (0.85 + 1.2 * grain), 0, 0.8)
# a soft general grime band under the top edge
dark = np.maximum(dark, 0.34 * np.exp(-yv * 6) * (0.6 + 0.4 * mid[None, :]))
grime = np.array([0.36, 0.33, 0.27], np.float32)
col = col * (1 - dark[..., None]) + grime[None, None, :] * dark[..., None] * col.mean() * 1.2
# splash dirt at the foot (bottom 0.45 m) with ragged top edge
foot = tile_noise(H, W, (4, 32), 9, 3)
fy = (yy - (1.0 - 0.6 / 4.0 - 0.08 * foot))
dirt = np.clip(fy * 10, 0, 1) * (0.55 + 0.45 * foot)
col *= (1.0 - 0.5 * dirt)[..., None]
col = col * (1 - 0.1 * dirt[..., None]) + np.array([0.42, 0.36, 0.28])[None, None, :] * 0.1 * dirt[..., None]
# chipped spots: small irregular patches of gray cement showing through, with a darker rim
chips = np.zeros((H, W), np.float32)
for i in range(6):
    cx, cy = rng.integers(0, W), rng.integers(int(H * 0.15), int(H * 0.95))
    r = rng.uniform(4, 11)
    yy2, xx2 = np.ogrid[-40:41, -40:41]
    blob = (xx2 ** 2 / (r * rng.uniform(0.6, 1.6)) ** 2 + yy2 ** 2 / r ** 2)
    nb = 1.0 - blob + (np.asarray(Image.fromarray((rng.random((9, 9)) * 255).astype(np.uint8)).resize((81, 81), Image.BICUBIC), np.float32) / 255 - 0.5) * 1.2
    m = np.clip(nb * 3, 0, 1).astype(np.float32)
    for dy in range(-40, 41):
        py = cy + dy
        if 0 <= py < H:
            xs = (cx + np.arange(-40, 41)) % W
            chips[py, xs] = np.maximum(chips[py, xs], m[dy + 40])
chipc = np.array([0.86, 0.84, 0.78], np.float32)
rim = np.clip(np.asarray(Image.fromarray((chips * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3)), np.float32) / 255 - chips, 0, 1)
col = col * (1 - chips[..., None]) + chipc[None, None, :] * chips[..., None] * detail[..., None]
col *= (1 - 0.12 * rim)[..., None]
save(col, 'stucco_col.jpg')

nrm = load(os.path.join(PLASTER, 'Plaster Normal GL.jpg'), (512, 512))
nrm = np.tile(nrm, (2, 4, 1))
n = nrm * 2 - 1
n[..., 0:2] *= 0.55  # sand finish, not swirls
n /= np.linalg.norm(n, axis=2, keepdims=True)
save(n * 0.5 + 0.5, 'stucco_nrm.jpg')

# ------------------------------------------------------------------ soffit / dirty concrete (4 m x 4 m)
cc = load(os.path.join(CONC, 'Concrete Color.jpg'), (1024, 1024))
lum = cc.mean(2, keepdims=True)
cc = lum * 0.85 + cc * 0.15
cc = (cc - cc.mean()) * 0.8 + 0.58
st = tile_noise(1024, 1024, (3, 3), 5)
stain = np.clip((st - 0.55) * 4, 0, 1)
cc *= (1 - 0.32 * stain)[..., None]
cc = cc * np.array([1.0, 0.98, 0.94])[None, None, :]
save(cc, 'soffit_col.jpg')

# ------------------------------------------------------------------ terracotta barrel tile
t = Image.open(os.path.join(TILE, 'Clay Tile Color.png')).convert('RGB').crop((0, 0, 41 * 24, 66 * 8))
t = np.asarray(t.resize((1024, 512), Image.LANCZOS), np.float32) / 255.0
L = t.mean(2)
# lift the black gaps (real barrel tile shows mortar / shadow, not ink black), recolor toward faded terracotta
L2 = 0.25 + 0.75 * L ** 0.8
terr = np.array([0.74, 0.42, 0.27], np.float32)
var = tile_noise(512, 1024, (8, 24), 13, 2)
tc = L2[..., None] / max(1e-3, np.percentile(L2, 70)) * terr[None, None, :] * (0.88 + 0.24 * var[..., None])
# sun-bleach (paler, grayer) on the upper half of each course, lichen-dark at the overlaps
course = (np.arange(512) % 64) / 64.0
tc = tc * (1 - 0.12 * course[:, None, None]) + 0.1 * (1 - course[:, None, None]) * np.array([0.8, 0.72, 0.62])
save(np.clip(tc, 0, 1), 'tile_col.jpg')
# height: barrel profile per column (24 per texture) + course step, then normals
xs = (np.arange(1024) % (1024 / 24)) / (1024 / 24)
barrel = np.sqrt(np.clip(1 - (2 * xs - 1) ** 2, 0, 1))
hgt = barrel[None, :] * 0.8 + (1 - course[:, None]) * 0.35 + L * 0.15
gy, gx = np.gradient(hgt * 6.0)
nn = np.stack([-gx, gy, np.ones_like(gx)], 2)
nn /= np.linalg.norm(nn, axis=2, keepdims=True)
save(nn * 0.5 + 0.5, 'tile_nrm.jpg')
