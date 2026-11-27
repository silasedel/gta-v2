#!/usr/bin/env python3
"""Contact sheets for the story3 missions (Mari's errands, the casino job): one sheet per mission from the stills of
tools/v2/story/story3_play.mjs --shots (docs/v2/shots/missions_nov20/story3_<mission>/*.png), in play order, each
still captioned with its cutscene or step name.

    python3 tools/v2/story/story3_sheet.py [story3_necklace ...]     default: every story3_* folder

Writes docs/v2/shots/missions_nov20/story3_<mission>.jpg.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = 'docs/v2/shots/missions_nov20'

TITLES = {
    'story3_necklace': ('Something That Shines (Mari)', 'Coral Coast Jewelers: pick a necklace, solid or plated, give it to Mari at the dive shop.'),
    'story3_flowers': ('Say It With Flowers (Mari)', 'The Bloom & Tide stand: choose the bouquet, carry it to Mari after her bad day.'),
    'story3_casino': ('House Money (Lou)', 'The Golden Palm: case the floor, fire alarm or rigged jackpot, the count room, out the dock, lose 3 stars.'),
}


def font(size, bold=False):
    for f in ('/System/Library/Fonts/Supplemental/Arial Bold.ttf' if bold else '/System/Library/Fonts/Supplemental/Arial.ttf',
              '/Library/Fonts/Arial.ttf'):
        if os.path.exists(f):
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def sheet(mission):
    d = os.path.join(ROOT, mission)
    files = sorted(f for f in os.listdir(d) if f.endswith('.png'))
    # cutscene stills (s2.<mission>.<scene>_a/_b) in the order they were taken: by file time
    files.sort(key=lambda f: os.path.getmtime(os.path.join(d, f)))
    if not files:
        return None
    cols = 4
    tw, th = 480, 270
    pad = 10
    head = 74
    rows = (len(files) + cols - 1) // cols
    W = cols * tw + (cols + 1) * pad
    H = head + rows * (th + 26 + pad) + pad
    img = Image.new('RGB', (W, H), (16, 14, 22))
    dr = ImageDraw.Draw(img)
    title, sub = TITLES.get(mission, (mission, ''))
    dr.text((pad + 4, 12), title, fill=(255, 155, 208), font=font(28, True))
    dr.text((pad + 4, 46), sub, fill=(220, 214, 230), font=font(17))
    small = font(15)
    for i, f in enumerate(files):
        r, c = divmod(i, cols)
        x = pad + c * (tw + pad)
        y = head + r * (th + 26 + pad)
        im = Image.open(os.path.join(d, f)).convert('RGB')
        im.thumbnail((tw, th))
        img.paste(im, (x, y))
        dr.text((x + 2, y + th + 4), f[:-4], fill=(190, 186, 200), font=small)
    out = os.path.join(ROOT, f'{mission}.jpg')
    img.save(out, quality=86)
    return out


def main():
    names = sys.argv[1:] or sorted(n for n in os.listdir(ROOT) if n.startswith('story3_') and os.path.isdir(os.path.join(ROOT, n)))
    for n in names:
        out = sheet(n)
        if out:
            print(out)


if __name__ == '__main__':
    main()
