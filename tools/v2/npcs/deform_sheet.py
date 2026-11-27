#!/usr/bin/env python3
# Before / after sheet of the rigging pass: pairs of deform_shots.py renders (top row before, bottom row after).
#   python3 tools/v2/npcs/deform_sheet.py <shots dir> <id> <out.jpg> [pose,pose,...]
import sys
from PIL import Image, ImageDraw
d, pid, out = sys.argv[1:4]
poses = (sys.argv[4] if len(sys.argv) > 4 else 'arm_up,arm_down,elbow,wrist,neck,sit_hip,crouch_knee').split(',')
S = 300
W = Image.new('RGB', (S * len(poses), S * 2 + 24), (32, 32, 32))
dr = ImageDraw.Draw(W)
for i, p in enumerate(poses):
    for r, tag in enumerate(('before', 'after')):
        try:
            W.paste(Image.open('%s/%s_%s_%s.png' % (d, pid, tag, p)).convert('RGB').resize((S, S)), (i * S, 24 + r * S))
        except FileNotFoundError:
            pass
    dr.text((i * S + 6, 5), (pid + ' (top before, bottom after)  ' if i == 0 else '') + p, fill=(230, 230, 230))
W.save(out, quality=88)
print('wrote', out)
