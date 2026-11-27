#!/usr/bin/env python3
# GPU-compressed albedo maps for the user's people (Nov 25, full-resolution pass), next to the WebP files in
# public/assets/npc/people/:
#   <id>_a.ktx2   1K crowd map, ETC1S (shown as ETC2 RGB: 0.7 MB on the GPU instead of 5.6)
#   <id>_a2.ktx2  2K close map, UASTC (ASTC 4x4: 5.6 MB instead of 22)
#   <id>_a4.ktx2  4K full map, UASTC, only for the people the story casts (ids named in src/story): the cutscene
#                 cast is pinned at level 2 (src/story/ready.js), which now shows the full 4K albedo
# The WebP maps are the input (the finished maps of the people pipeline) and stay as the fallback. index.json gets
# meta.ktx2 = the list of compressed maps per person (src/npc/people/lib.js texFile()).
#   python3 tools/v2/textures/people_ktx2.py [--only a,a2,a4] [id ...]
import json
import os
import re
import sys
import tempfile

import cv2

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from upgrade_glb import encode_ktx2  # noqa: E402

ROOT = 'public/assets/npc/people'
KINDS = {'a': 'etc1s', 'a2': 'uastc', 'a4': 'uastc'}


def story_cast_ids():
    """person ids the story code names (missions, cutscenes, staged sets)"""
    ids = set()
    for dp, dn, fn in os.walk('src/story'):
        for n in fn:
            if n.endswith('.js'):
                with open(os.path.join(dp, n), encoding='utf8') as f:
                    ids.update(re.findall(r"['\"]((?:p|c)\d{2,3})['\"]", f.read()))
    return ids


def main():
    args = sys.argv[1:]
    only = set(KINDS)
    if args and args[0] == '--only':
        only = set(args[1].split(','))
        args = args[2:]
    path = os.path.join(ROOT, 'index.json')
    with open(path) as f:
        index = json.load(f)
    cast = story_cast_ids()
    want = set(args)
    with tempfile.TemporaryDirectory() as tmp:
        for meta in index['people']:
            pid = meta['id']
            if want and pid not in want:
                continue
            have = set(meta.get('ktx2', []))
            for kind, codec in KINDS.items():
                if kind not in only:
                    continue
                if kind == 'a4' and pid not in cast:
                    continue
                src = os.path.join(ROOT, f'{pid}_{kind}.webp')
                if not os.path.exists(src):
                    continue
                bgr = cv2.imread(src, cv2.IMREAD_COLOR)
                if kind == 'a4' and max(bgr.shape[:2]) < 4096:
                    continue  # a few people only have a 2K "4K" map: the a2 file covers them
                img = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGBA)
                data = encode_ktx2(img, 'color', codec, tmp)
                with open(src[:-5] + '.ktx2', 'wb') as f:
                    f.write(data)
                have.add(kind)
            if have:
                meta['ktx2'] = sorted(have)
            print(f"[people] {pid} {meta.get('ktx2')}", flush=True)
            # written after every person, so a stopped run keeps what it finished
            with open(path, 'w') as f:
                json.dump(index, f, indent=1)


if __name__ == '__main__':
    main()
