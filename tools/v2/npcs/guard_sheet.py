#!/usr/bin/env python3
# Guard pose sheets from tools/v2/npcs/guard-poses.mjs shots: per pose the row at eye level, then every guard from the
# front and the side (center crop). With two tags, the second tag's close-ups go under the first (before / after).
#   python3 tools/v2/npcs/guard_sheet.py after [before]   -> docs/v2/shots/rig_nov20/guards_<pose>.jpg
import sys, os
from PIL import Image, ImageDraw
RAW = 'docs/v2/shots/rig_nov20/raw'
OUT = 'docs/v2/shots/rig_nov20'
tags = sys.argv[1:]
IDS = ['p201', 'p202', 'p203', 'p204', 'p205', 'p206', 'p207']
CW, CH = 230, 300


def crop(path):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    c = im.crop((w // 2 - int(h * 0.36), int(h * 0.02), w // 2 + int(h * 0.36), int(h * 0.96)))
    return c.resize((CW, CH))


for pose in ('cross_arms', 'clasp_belt', 'radio_check'):
    rows = []
    for tag in tags:
        for view in ('front', 'side'):
            files = ['%s/guards_%s_%s_%s_%s.jpg' % (RAW, tag, pose, i, view) for i in IDS]
            if all(os.path.exists(f) for f in files):
                rows.append(('%s %s' % (tag, view), [crop(f) for f in files]))
    if not rows:
        continue
    row_img = '%s/guards_%s_%s_row.jpg' % (RAW, tags[0], pose)
    top = Image.open(row_img).convert('RGB').resize((CW * 7, int(CW * 7 * 720 / 1280))) if os.path.exists(row_img) else None
    H = (top.height if top else 0) + len(rows) * (CH + 18) + 26
    S = Image.new('RGB', (CW * 7, H), (24, 24, 24))
    d = ImageDraw.Draw(S)
    d.text((8, 6), '%s: the seven guards (p201-p207), %s' % (pose, ' / '.join(tags)), fill=(235, 235, 235))
    y = 26
    if top:
        S.paste(top, (0, y))
        y += top.height
    for label, ims in rows:
        d.text((8, y + 3), label, fill=(235, 235, 235))
        y += 18
        for k, im in enumerate(ims):
            S.paste(im, (k * CW, y))
        y += CH
    S.save('%s/guards_%s.jpg' % (OUT, pose), quality=86)
    print('wrote', pose)
