#!/usr/bin/env python3
# Mari: repaint the dark baked texels at the back of the armpits (Nov 20, lead: "blend in the surrounding skin tone with
# matching detail"). Her scan stood arms down, so the scanner baked a near-black occlusion where the arm met the back;
# with the arm swinging (walking, running) those texels read as holes. Faces of the cleaned scan
# (apose_lifeguard.py <id>_scan.npz, arms down) at the back of each armpit whose albedo is much darker than the skin
# around them are rasterized into a feathered UV mask; inside it every texel keeps its own fine detail (its ratio to a
# blurred copy) on top of the blurred surrounding-skin color.
#   python3 tools/v2/player/armpit_paint.py <scan.npz> <albedo.webp> [<albedo_1k.webp> ...]   (in place)
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

S = np.load(sys.argv[1])
V, LS, LT, LV, LUV = S['verts'], S['loop_start'], S['loop_total'], S['loop_vert'], S['loop_uv']
H = V[:, 2].max()


def face_data():
    """per face: 3D center and its UV polygon (Blender UVs, v up)"""
    cen = np.zeros((len(LS), 3))
    uvs = []
    for f, (s, t) in enumerate(zip(LS, LT)):
        idx = LV[s : s + t]
        cen[f] = V[idx].mean(0)
        uvs.append(LUV[s : s + t])
    return cen, uvs


C, UV = face_data()
ax = np.abs(C[:, 0])
# back of the armpit (front is -Y): between the arm and the back, at armpit height
zone = (C[:, 2] > 0.66 * H) & (C[:, 2] < 0.81 * H) & (ax > 0.08) & (ax < 0.25) & (C[:, 1] > -0.02)
# the surrounding skin for the reference tone: a wider band around it
ring = (C[:, 2] > 0.6 * H) & (C[:, 2] < 0.86 * H) & (ax > 0.06) & (ax < 0.3) & (C[:, 1] > -0.06)


def sample(img, uvp):
    h, w = img.shape[:2]
    u = np.clip((uvp[:, 0] * w).astype(int), 0, w - 1)
    v = np.clip(((1 - uvp[:, 1]) * h).astype(int), 0, h - 1)
    return img[v, u].mean(0)


for path in sys.argv[2:]:
    im = Image.open(path).convert('RGB')
    A = np.asarray(im).astype(np.float32) / 255
    h, w = A.shape[:2]
    col = np.array([sample(A, UV[f]) if (zone[f] or ring[f]) else np.zeros(3) for f in range(len(UV))])
    lum = col @ np.array([0.3, 0.59, 0.11])
    skin = ring & (col[:, 0] > col[:, 2] * 1.15) & (lum > 0.2) & (lum < 0.85)
    ref = np.median(col[skin], 0)
    ref_l = float(ref @ np.array([0.3, 0.59, 0.11]))
    dark = zone & (lum < 0.72 * ref_l)
    mask = Image.new('L', (w, h), 0)
    g = ImageDraw.Draw(mask)
    for f in np.where(dark)[0]:
        pts = [(float(u * w), float((1 - v) * h)) for u, v in UV[f]]
        g.polygon(pts, fill=255)
    r = max(2, w // 512)
    mask = mask.filter(ImageFilter.MaxFilter(2 * r + 1)).filter(ImageFilter.GaussianBlur(r * 1.5))
    M = np.asarray(mask).astype(np.float32)[:, :, None] / 255
    # detail = the texel over its blurred surroundings; tone = the reference skin color
    blur = np.asarray(im.filter(ImageFilter.GaussianBlur(w / 256))).astype(np.float32) / 255
    detail = np.clip(A / np.maximum(blur, 0.02), 0.6, 1.6)
    painted = np.clip(ref[None, None, :] * detail, 0, 1)
    out = A * (1 - M) + painted * M
    Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(path, quality=92)
    print('[armpit_paint]', path, 'faces', int(dark.sum()), 'of zone', int(zone.sum()), 'ref', np.round(ref, 3),
          'texels', int((M[:, :, 0] > 0.5).sum()), flush=True)
