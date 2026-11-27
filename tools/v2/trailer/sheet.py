"""Contact sheet of captured trailer clips for review: one row per clip (first, middle, last frame).
Usage: python3 -I tools/v2/trailer/sheet.py <out.jpg> <clip id> [<clip id> ...]
Reads docs/v2/trailer/frames/<clip>/ (still_*.jpg from a --stills run, else f*.jpg)."""

import os
import sys

from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
FR = os.path.join(ROOT, "docs", "v2", "trailer", "frames")
W, H = 480, 270

out, ids = sys.argv[1], sys.argv[2:]
rows = []
for cid in ids:
    d = os.path.join(FR, cid)
    if not os.path.isdir(d):
        continue
    fs = sorted(f for f in os.listdir(d) if f.endswith(".jpg"))
    st = [f for f in fs if f.startswith("still_")] or fs
    pick = [st[0], st[len(st) // 2], st[-1]] if st else []
    rows.append((cid, [os.path.join(d, f) for f in pick]))

sheet = Image.new("RGB", (W * 3, (H + 22) * max(1, len(rows))), (20, 20, 22))
dr = ImageDraw.Draw(sheet)
for r, (cid, files) in enumerate(rows):
    y = r * (H + 22)
    dr.text((6, y + 4), cid, fill=(230, 230, 230))
    for c, f in enumerate(files):
        sheet.paste(Image.open(f).convert("RGB").resize((W, H)), (c * W, y + 22))
sheet.save(out, quality=85)
print(out, len(rows), "rows")
