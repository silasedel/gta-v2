#!/usr/bin/env python3
# GPU-compressed copies of the two heroes' maps (Nov 25): albedo (4096, sRGB), normal (4096) and ORM (2048) of
# public/assets/characters/{nico_tripo,mari}/ -> .ktx2 next to the .webp files (UASTC + zstd, mips). The WebP files
# are the finished maps (tools/v2/player/textures.py plus the hand fixes after it), so they are the input; they stay
# as the fallback (src/player/nicoTripo/index.js loadHeroMap).
#   python3 tools/v2/textures/hero_ktx2.py [dir ...]
import os
import sys
import tempfile

import cv2

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from upgrade_glb import encode_ktx2  # noqa: E402

DIRS = ['public/assets/characters/nico_tripo', 'public/assets/characters/mari']
MAPS = [('albedo.webp', 'color'), ('normal.webp', 'normal'), ('orm.webp', 'data')]


def main():
    dirs = sys.argv[1:] or DIRS
    with tempfile.TemporaryDirectory() as tmp:
        for d in dirs:
            for name, role in MAPS:
                src = os.path.join(d, name)
                bgr = cv2.imread(src, cv2.IMREAD_COLOR)
                img = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGBA)
                data = encode_ktx2(img, role, 'uastc', tmp)
                out = src[:-5] + '.ktx2'
                with open(out, 'wb') as f:
                    f.write(data)
                h, w = img.shape[:2]
                print(f'[hero] {out} {w}x{h} {len(data) // 1024} KB')


if __name__ == '__main__':
    main()
