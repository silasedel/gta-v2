#!/usr/bin/env python3
"""Contact sheets for the Miami city missions, jobs and street events (story6): one sheet per mission from the stills of
tools/v2/story/story6_play.mjs --shots and story6_street.mjs (docs/v2/shots/missions_nov22/<mission>/*.png), in play order, each still
captioned with its cutscene or step name.

    python3 tools/v2/story/story6_sheet.py [mission ...]     default: every mission folder

Writes docs/v2/shots/missions_nov22/story6_<mission>_sheet.jpg.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = 'docs/v2/shots/missions_nov22'

TITLES = {
    'velvetRope': ('Velvet Rope (Jules, South Beach)', 'Get singer Coco Reyes out of the 8th St club past the Zamora men: fight out the front, or slip out the side and shake the tail.'),
    'longLens': ('Long Lens (Rosa, downtown)', 'Long-lens photos of Councilman Voss taking an envelope: blackmail him (his men attack) or sell them to a reporter in Brickell.'),
    'calleOcho': ('Calle Ocho (Manny, Little Havana)', 'Street race against Rafi from Flagler to the Brickell tower for cash or his car; the police join, then lose them.'),
    'armoredTruck': ('Armored Truck (Lou, downtown)', 'Stop the armored van (box it in or wreck it), drop the guards, pry the back doors, grab the bags, lose three stars.'),
    'midnightTide': ('Midnight Tide (Coco, Miami Beach)', 'Aboard the Zamora party yacht past the bouncer or up the swim ladder, take the watch, escape by water.'),
    'portBox': ('Port Box (Cisco, Dodge Island)', 'Check container seals for 447, load it on the yard truck, roll out the gate slow (or get shot at).'),
    'rosa': ('Job  Rosa\'s Favor (Rosa)', 'Repeatable: collect a debt (take what he has, or lean on him and chase him) or deliver a package against the clock.'),
    'manny': ('Job  Manny\'s Tow Work (Manny)', 'Repeatable: stop a car that skipped the lot, or escort his tow truck past Rafi\'s boys.'),
    'jules': ('Job  Jules\'s List (Jules)', 'Repeatable: wristbands across South Beach before doors open, a collection, or escort the DJ.'),
    'jail': ('Walk-in jail (precinct holding block)', 'Busted near a precinct: a real cell. Sleep on the bunk (morning release) or lift the keys / pick the lock and take the cruiser out front, three stars.'),
    'street': ('Street events with choices', 'Mugging, shoplifter, crash with a trapped driver, police chase, breakdown: help, ignore, rob or chase.'),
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
    out = os.path.join(ROOT, f'story6_{mission}_sheet.jpg')
    img.save(out, quality=86)
    return out


def main():
    names = sys.argv[1:] or sorted(n for n in os.listdir(ROOT) if os.path.isdir(os.path.join(ROOT, n)))
    for n in names:
        out = sheet(n)
        if out:
            print(out)


if __name__ == '__main__':
    main()
