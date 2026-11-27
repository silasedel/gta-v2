# Southline metro, Nov 20: high-res station surfaces (color / OpenGL normal / roughness) for the code-built stations.
#   python3 tools/v2/metro/hd_textures.py            -> public/assets/metro/hd/*.jpg
# The micro detail (pores, trowel marks, grain) comes from the library's "Concrete 3 - Gray Poured Concrete PBR" scan
# (Models/Textures, 4096 px); the tile layouts, grout, bevels, tactile domes and nosing are drawn here, so every map
# lines up with its normal and roughness map exactly and tiles seamlessly.
import os
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
LIB = os.path.join(ROOT, 'Models/Textures/Concrete 3 - Gray Poured Concrete PBR')
OUT = os.path.join(ROOT, 'public/assets/metro/hd')
os.makedirs(OUT, exist_ok=True)
RNG = np.random.default_rng(20261120)


def load_lib(name, size):
    im = Image.open(os.path.join(LIB, name)).convert('L').resize((size, size), Image.LANCZOS)
    return np.asarray(im, dtype=np.float32) / 255.0


def tileable(a):
    # the scan is not seamless: blend it with its own half-offset copy under a smooth cross mask
    s = a.shape[0]
    b = np.roll(np.roll(a, s // 2, 0), s // 2, 1)
    t = np.linspace(-1, 1, s)
    w1 = np.clip(1.6 - np.abs(t) * 1.6, 0, 1)
    m = np.minimum(w1[:, None], w1[None, :]) ** 0.7
    return a * m + b * (1 - m)


def save_rgb(name, rgb, q=90):
    Image.fromarray(np.clip(rgb * 255, 0, 255).astype(np.uint8), 'RGB').save(
        os.path.join(OUT, name), quality=q, subsampling=0
    )


def save_gray(name, g, q=90):
    Image.fromarray(np.clip(g * 255, 0, 255).astype(np.uint8), 'L').convert('RGB').save(
        os.path.join(OUT, name), quality=q
    )


def normal_from_height(h, strength):
    # wrap-around gradients so the normal map tiles too; OpenGL (+Y up) convention for three.js
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * strength
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def box_profile(u, half, bevel):
    # 1 on the tile face, falling to 0 over `bevel` px at the edges (rounded glaze edge)
    d = half - np.abs(u)
    return np.clip(d / bevel, 0, 1) ** 0.6


def grime(size, scale, seed):
    r = np.random.default_rng(seed)
    n = r.random((size // scale + 2, size // scale + 2)).astype(np.float32)
    n = ndimage.zoom(n, scale, order=3)[:size, :size]
    n = ndimage.gaussian_filter(n, scale * 0.6, mode='wrap')
    n = (n - n.min()) / (n.max() - n.min() + 1e-6)
    return n


# ------------------------------------------------------------------ 1. glazed wall tiles (brick bond)
def wall_tiles(S=2048, cols=8, rows=16, base=(0.93, 0.92, 0.88), name='wall'):
    # texture = 1.2 m x 1.2 m: 15 x 7.5 cm tiles, half-bond, 3 mm grout, beveled glaze
    tw, th = S / cols, S / rows
    y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    row = np.floor(y / th)
    xs = x + (row % 2) * tw / 2
    col = np.floor(xs / tw) % cols
    u = (xs % tw) - tw / 2
    v = (y % th) - th / 2
    grout = 4.0
    face = np.minimum(box_profile(u, tw / 2 - grout / 2, 9), box_profile(v, th / 2 - grout / 2, 9))
    tile_id = (row * cols + col).astype(np.int64)
    tvar = RNG.random(cols * rows * 2)[tile_id % (cols * rows * 2)]
    conc = tileable(load_lib('Concrete Color.jpg', S))
    conc_h = tileable(load_lib('Concrete Height.jpg', S))
    # glaze: very slight wave across each tile, a little color drift tile to tile
    wave = np.sin((x + tile_id * 37.0) * 0.011) * np.cos((y + tile_id * 11.0) * 0.017)
    height = face * (1.0 + 0.04 * wave) + (1 - (face > 0.01)) * conc_h * 0.25
    g = grime(S, 64, 3)
    col_rgb = np.empty((S, S, 3), np.float32)
    for i in range(3):
        tile_c = base[i] * (0.965 + 0.05 * tvar) - 0.025 * g
        grout_c = 0.55 + 0.25 * conc - 0.06 * i * 0.3
        col_rgb[..., i] = tile_c * (face > 0.02) + grout_c * (face <= 0.02)
    # soft darkening into the bevel (shadowed glaze edge) and dirt settling in the grout
    edge = np.clip(face * 2.2, 0, 1)
    col_rgb *= (0.82 + 0.18 * edge)[..., None]
    rough = np.where(face > 0.02, 0.16 + 0.08 * g + 0.04 * tvar, 0.88 + 0.08 * conc)
    save_rgb(name + '_c.jpg', col_rgb)
    save_rgb(name + '_n.jpg', normal_from_height(ndimage.gaussian_filter(height, 1.0), 3.2))
    save_gray(name + '_r.jpg', rough)


# ------------------------------------------------------------------ 2. platform floor: polished terrazzo slabs
def floor_slabs(S=2048, n=4, name='floor'):
    # texture = 2.4 m: 60 cm slabs, 4 mm grout; terrazzo chips (two stone colors) in a warm gray matrix
    t = S / n
    y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    u = (x % t) - t / 2
    v = (y % t) - t / 2
    face = np.minimum(box_profile(u, t / 2 - 3, 4), box_profile(v, t / 2 - 3, 4))
    sid = (np.floor(y / t) * n + np.floor(x / t)).astype(np.int64)
    svar = RNG.random(n * n)[sid]
    conc = tileable(load_lib('Concrete Color.jpg', S))
    conc_h = tileable(load_lib('Concrete Height.jpg', S))
    rgb = np.empty((S, S, 3), np.float32)
    base = np.array([0.70, 0.68, 0.64])
    for i in range(3):
        rgb[..., i] = base[i] * (0.9 + 0.12 * conc) * (0.97 + 0.05 * svar)
    # chips: scattered irregular flecks (black basalt, white marble, a few coral glass bits for the brand)
    chips = np.zeros((S, S), np.float32)
    chip_col = np.zeros((S, S, 3), np.float32)
    pal = [((0.16, 0.16, 0.17), 0.5), ((0.95, 0.94, 0.9), 0.4), ((0.86, 0.45, 0.38), 0.1)]
    for c, frac in pal:
        k = int(26000 * frac)
        cx = RNG.integers(0, S, k)
        cy = RNG.integers(0, S, k)
        rr = RNG.integers(1, 5, k)
        m = np.zeros((S, S), np.float32)
        m[cy, cx] = rr
        m = ndimage.grey_dilation(m, size=(5, 5), mode="wrap") > 0
        m = ndimage.binary_opening(m, iterations=1)
        chips = np.maximum(chips, m)
        for i in range(3):
            chip_col[..., i] = np.where(m, c[i], chip_col[..., i])
    rgb = rgb * (1 - chips[..., None]) + chip_col * chips[..., None] * (0.92 + 0.1 * conc[..., None])
    g = grime(S, 128, 7)
    rgb *= (0.92 + 0.08 * (1 - g))[..., None]
    grout = face <= 0.05
    rgb[grout] = np.array([0.36, 0.35, 0.33]) * (0.8 + 0.3 * conc[grout][:, None])
    height = face * (1 + 0.02 * conc_h) + (~grout) * chips * 0.01
    rough = np.where(grout, 0.92, 0.28 + 0.22 * g + 0.08 * conc)
    save_rgb(name + '_c.jpg', rgb)
    save_rgb(name + '_n.jpg', normal_from_height(ndimage.gaussian_filter(height, 0.8), 2.4))
    save_gray(name + '_r.jpg', rough)


# ------------------------------------------------------------------ 3. tactile edge strip (yellow truncated domes)
def tactile(S=1024, name='tactile'):
    # 60 cm x 60 cm square of truncated domes on 6 cm centers (ADA-style), safety yellow, worn where people stand
    y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    pitch = S / 10
    u = (x % pitch) - pitch / 2
    v = (y % pitch) - pitch / 2
    r = np.sqrt(u * u + v * v)
    dome = np.clip((pitch * 0.36 - r) / (pitch * 0.12), 0, 1) ** 0.5
    conc = tileable(load_lib('Concrete Color.jpg', S))
    g = grime(S, 64, 11)
    rgb = np.empty((S, S, 3), np.float32)
    yel = np.array([0.98, 0.77, 0.12])
    for i in range(3):
        rgb[..., i] = yel[i] * (0.86 + 0.14 * conc) * (1 - 0.22 * g)
    rgb *= (0.88 + 0.12 * dome)[..., None]
    rough = 0.55 + 0.25 * g - 0.15 * dome
    save_rgb(name + '_c.jpg', rgb)
    save_rgb(name + '_n.jpg', normal_from_height(ndimage.gaussian_filter(dome, 1.2), 6.0))
    save_gray(name + '_r.jpg', rough)


# ------------------------------------------------------------------ 4. stair nosing (anti-slip grit insert)
def nosing(S=1024, name='nosing'):
    # 1 m x 1 m: black aluminum nosing with a coral grit strip (grooves along the step), repeated across the tread
    y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    groove = (np.sin(y / S * 2 * np.pi * 24) > 0.55).astype(np.float32)
    grit = RNG.random((S, S)).astype(np.float32)
    grit = ndimage.gaussian_filter(grit, 0.7, mode='wrap')
    band = ((y % (S / 2)) < S * 0.3).astype(np.float32)
    rgb = np.empty((S, S, 3), np.float32)
    alu = np.array([0.16, 0.16, 0.17])
    cor = np.array([0.93, 0.42, 0.33])
    for i in range(3):
        rgb[..., i] = np.where(band > 0, cor[i] * (0.75 + 0.35 * grit), alu[i] * (0.8 + 0.4 * grit)) * (
            1 - 0.35 * groove
        )
    h = band * 0.3 + grit * 0.25 - groove * 0.3
    rough = np.where(band > 0, 0.85, 0.45) + 0.1 * grit
    save_rgb(name + '_c.jpg', rgb)
    save_rgb(name + '_n.jpg', normal_from_height(ndimage.gaussian_filter(h, 0.8), 5.0))
    save_gray(name + '_r.jpg', rough)


# ------------------------------------------------------------------ 5. brushed stainless (column cladding, handrails, PSD frames)
def brushed(S=1024, name='steel'):
    n = RNG.random((S, S)).astype(np.float32)
    streak = ndimage.gaussian_filter(n, (0.6, 40), mode='wrap')  # long along x
    streak = (streak - streak.min()) / (streak.max() - streak.min())
    fine = ndimage.gaussian_filter(RNG.random((S, S)).astype(np.float32), (0.4, 8), mode='wrap')
    g = grime(S, 128, 5)
    v = 0.62 + 0.18 * streak + 0.08 * fine - 0.1 * g
    rgb = np.stack([v * 0.98, v * 0.99, v * 1.0], -1)
    rough = 0.28 + 0.14 * streak + 0.15 * g
    save_rgb(name + '_c.jpg', rgb)
    save_rgb(name + '_n.jpg', normal_from_height(streak * 0.6 + fine * 0.4, 1.4))
    save_gray(name + '_r.jpg', rough)


# ------------------------------------------------------------------ 6. linear metal slat ceiling
def slats(S=1024, name='slats'):
    # 1 m: 10 cm painted aluminum slats with 2 cm black reveals
    y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    p = S / 10
    u = (y % p) - p / 2
    face = box_profile(u, p / 2 - p * 0.1, 6)
    conc = tileable(load_lib('Concrete Color.jpg', S))
    rgb = np.empty((S, S, 3), np.float32)
    base = np.array([0.80, 0.80, 0.79])
    for i in range(3):
        rgb[..., i] = np.where(face > 0.05, base[i] * (0.94 + 0.08 * conc), 0.05)
    rgb *= (0.75 + 0.25 * face)[..., None]
    rough = np.where(face > 0.05, 0.42 + 0.1 * conc, 0.9)
    save_rgb(name + '_c.jpg', rgb)
    save_rgb(name + '_n.jpg', normal_from_height(ndimage.gaussian_filter(face, 1.5), 2.5))
    save_gray(name + '_r.jpg', rough)


# ------------------------------------------------------------------ 7. bare concrete (tunnels, track walls, soffits)
def concrete(S=2048, name='concrete'):
    c = tileable(load_lib('Concrete Color.jpg', S))
    h = tileable(load_lib('Concrete Height.jpg', S))
    r = tileable(load_lib('Concrete Roughness.jpg', S))
    g = grime(S, 128, 13)
    # rain-streak-like leaching down the wall (y), sooty for a tunnel
    streak = ndimage.gaussian_filter(RNG.random((S, S)).astype(np.float32), (60, 2), mode='wrap')
    streak = (streak - streak.min()) / (streak.max() - streak.min())
    v = (0.52 + 0.4 * (c - 0.5)) * (1 - 0.25 * g) * (0.9 + 0.12 * streak)
    rgb = np.stack([v * 1.0, v * 0.99, v * 0.96], -1)
    save_rgb(name + '_c.jpg', rgb)
    save_rgb(name + '_n.jpg', normal_from_height(ndimage.gaussian_filter(h, 0.8), 4.0))
    save_gray(name + '_r.jpg', np.clip(0.75 + 0.2 * (r - 0.5) + 0.1 * g, 0, 1))


if __name__ == '__main__':
    wall_tiles()
    wall_tiles(base=(0.94, 0.47, 0.38), name='wall_coral')  # accent band tiles (Southline coral)
    floor_slabs()
    tactile()
    nosing()
    brushed()
    slats()
    concrete()
    print('wrote', sorted(os.listdir(OUT)))
