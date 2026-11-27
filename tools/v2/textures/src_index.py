#!/usr/bin/env python3
# Index of the user's source textures (Models/ and unpacked inbox zips) for the full-resolution pass (Nov 25).
# Every image of at least MIN_PX on its long side gets a 64 x 64 RGBA thumbnail, so a texture that a converter
# shrank into a GLB can be traced back to the original file it came from (tools/v2/textures/upgrade_glb.py).
#   python3 tools/v2/textures/src_index.py <out.npz> <dir> [<dir> ...]
# The index is a cache: entries whose path, size and mtime did not change are reused from an existing <out.npz>.
import os
import sys
from multiprocessing import Pool

import cv2
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
MIN_PX = 1000
THUMB = 64
EXTS = ('.png', '.jpg', '.jpeg', '.tga', '.webp', '.tif', '.tiff', '.bmp')
SKIP_DIRS = ('/_Zips/', '/audio/', '/__MACOSX/')


def read_any(path):
    """-> uint8 RGBA array (h, w, 4) or None; 16-bit and gray images are converted"""
    im = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if im is None:
        try:
            p = Image.open(path)
            p = p.convert('RGBA')
            return np.asarray(p)
        except Exception:
            return None
    if im.dtype == np.uint16:
        im = (im >> 8).astype(np.uint8)
    elif im.dtype != np.uint8:
        im = np.clip(im * 255.0, 0, 255).astype(np.uint8)
    if im.ndim == 2:
        im = cv2.cvtColor(im, cv2.COLOR_GRAY2RGBA)
    elif im.shape[2] == 3:
        im = cv2.cvtColor(im, cv2.COLOR_BGR2RGBA)
    else:
        im = cv2.cvtColor(im, cv2.COLOR_BGRA2RGBA)
    return im


def image_size(path):
    try:
        with Image.open(path) as p:
            return p.size
    except Exception:
        return None


def thumb_of(path):
    """-> (path, w, h, thumb uint8 64x64x4) or None"""
    size = image_size(path)
    if not size or max(size) < MIN_PX:
        return None
    im = read_any(path)
    if im is None:
        return None
    h, w = im.shape[:2]
    t = cv2.resize(im, (THUMB, THUMB), interpolation=cv2.INTER_AREA)
    return (path, w, h, t)


def walk(dirs):
    for d in dirs:
        for dp, dn, fn in os.walk(d):
            if any(s in dp + '/' for s in SKIP_DIRS):
                continue
            for n in fn:
                if n.lower().endswith(EXTS) and not n.startswith('._'):
                    yield os.path.join(dp, n)


def key_of(path):
    st = os.stat(path)
    return f'{path}|{st.st_size}|{int(st.st_mtime)}'


def main():
    out = sys.argv[1]
    dirs = sys.argv[2:]
    old = {}
    if os.path.exists(out):
        z = np.load(out, allow_pickle=True)
        for k, w, h, t in zip(z['keys'], z['w'], z['h'], z['thumbs']):
            old[str(k)] = (int(w), int(h), t)
    paths = list(walk(dirs))
    keys = [key_of(p) for p in paths]
    todo = [p for p, k in zip(paths, keys) if k not in old]
    print(f'[index] {len(paths)} images, {len(todo)} new', flush=True)
    fresh = {}
    with Pool(4) as pool:
        for i, r in enumerate(pool.imap_unordered(thumb_of, todo, chunksize=4)):
            if r:
                fresh[r[0]] = r[1:]
            if i % 500 == 0:
                print(f'[index] {i}/{len(todo)}', flush=True)
    rows = []
    for p, k in zip(paths, keys):
        if k in old:
            rows.append((k, *old[k]))
        elif p in fresh:
            rows.append((k, *fresh[p]))
    np.savez(
        out,
        keys=np.array([r[0] for r in rows], dtype=object),
        w=np.array([r[1] for r in rows], np.int32),
        h=np.array([r[2] for r in rows], np.int32),
        thumbs=np.stack([r[3] for r in rows]) if rows else np.zeros((0, THUMB, THUMB, 4), np.uint8),
    )
    print(f'[index] wrote {len(rows)} entries to {out}')


if __name__ == '__main__':
    main()
