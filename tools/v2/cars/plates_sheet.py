#!/usr/bin/env python3
# Contact sheet of the plate audit shots (tools/v2/cars/plates_audit.mjs):
#   python3 tools/v2/cars/plates_sheet.py <shotdir> <out.jpg> [view=rear] [cols=8] [w=320]
import math
import os
import sys

from PIL import Image, ImageDraw

shots = sys.argv[1]
out = sys.argv[2]
view = sys.argv[3] if len(sys.argv) > 3 else 'rear'
cols = int(sys.argv[4]) if len(sys.argv) > 4 else 8
w = int(sys.argv[5]) if len(sys.argv) > 5 else 320

files = sorted(f for f in os.listdir(shots) if f.endswith('_' + view + '.jpg'))
if not files:
    sys.exit('no shots for view ' + view)
first = Image.open(os.path.join(shots, files[0]))
h = int(w * first.height / first.width)
rows = math.ceil(len(files) / cols)
sheet = Image.new('RGB', (cols * w, rows * h), (20, 20, 20))
draw = ImageDraw.Draw(sheet)
for k, name in enumerate(files):
    im = Image.open(os.path.join(shots, name)).convert('RGB')
    x = (k % cols) * w
    y = (k // cols) * h
    sheet.paste(im.resize((w, h), Image.LANCZOS), (x, y))
    label = name.rsplit('_', 1)[0]
    draw.rectangle((x, y, x + 8 + 7 * len(label), y + 16), fill=(0, 0, 0))
    draw.text((x + 4, y + 2), label, fill=(255, 255, 0))
sheet.save(out, quality=88)
print('wrote', out, len(files), 'cars')
