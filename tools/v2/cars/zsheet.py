"""Before / after sheet for the Nov 20 car layer fixes.

python3 tools/v2/cars/zsheet.py <before_dir> <after_dir> <out.jpg> [crop x0,y0,x1,y1]
Pairs every image name present in both folders: left = before (?carlayers=0), right = after.
"""
import os
import sys

from PIL import Image, ImageDraw

before, after, out = sys.argv[1:4]
crop = tuple(int(v) for v in sys.argv[4].split(',')) if len(sys.argv) > 4 else None
names = sorted(
    f for f in os.listdir(after)
    if f.endswith('.jpg') and os.path.exists(os.path.join(before, f))
)
W, H = 800, 450
sheet = Image.new('RGB', (W * 2, H * len(names)), (20, 20, 20))
for row, name in enumerate(names):
    for col, folder in enumerate((before, after)):
        im = Image.open(os.path.join(folder, name))
        if crop:
            im = im.crop(crop)
        im = im.resize((W, H), Image.LANCZOS)
        label = name[:-4] + ('  before' if col == 0 else '  after')
        d = ImageDraw.Draw(im)
        d.rectangle((0, 0, 8 * len(label) + 12, 22), fill=(0, 0, 0))
        d.text((6, 5), label, fill=(255, 230, 0))
        sheet.paste(im, (col * W, row * H))
sheet.save(out, quality=86)
print(out, len(names), 'pairs')
