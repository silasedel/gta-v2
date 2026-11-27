#!/usr/bin/env python3
"""Contact sheets for the story after the intro: one sheet per mission from the stills of
tools/v2/story/story2_play.mjs --shots (docs/v2/shots/missions_nov20/<mission>/*.png), in play order, each still
captioned with its cutscene or step name.

    python3 tools/v2/story/story2_sheet.py [mission ...]     default: every mission folder

Writes docs/v2/shots/missions_nov20/<mission>_sheet.jpg.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = 'docs/v2/shots/missions_nov20'

TITLES = {
    'hardware': ('1  Hardware (Lou)', 'Lou calls; buy a gun at Ironpine; the Sawgrass Boys ambush outside: fight or get away.'),
    'pastDue': ('2  Past Due (Vale)', 'Collect from Walt at the bait shop: lean on him and chase him, or hear him out.'),
    'deepWater': ('3  Deep Water (Cisco)', 'Boat to the wreck, dive with a two-minute tank, three cases (a fourth in the hull).'),
    'tailLights': ('4  Tail Lights (Dex)', 'The skimmer\'s gray sedan: run him off the road, or tail him to the drop.'),
    'wheelman': ('5  Wheelman (Lou)', 'Getaway driver for a bank job: swap to the clean car, or lose three stars.'),
    'insideWoman': ('6  Inside Woman (Mari + Nico)', 'Mari takes Royce\'s book (charm or bluff), switch to Nico for the pickup and the chase.'),
    'cleanSweep': ('7  Clean Sweep (Lou)', 'Night at the Key West air station: fence or fuel van, take the schedule unseen.'),
    'nightRun': ('8  Night Run (Cisco)', 'Bales to Marathon at night past a police searchlight: dark and quiet, or flat out.'),
    'carOrder': ('Job  Car Order (Gus)', 'Gus texts a wanted car (model, color, area): find it, steal it, lose the heat, deliver it clean.'),
    'pearl': ('Job  Pearl\'s Errand (Pearl)', 'A delivery across Key Largo against the clock, or a repo (the owner calls the police).'),
    'hal': ('Job  Cold Cargo (Hal)', 'A cooler of fish by boat to a buyer on the water before it goes warm.'),
    'tito': ('Job  Highway Pot (Tito)', 'A street race down the Overseas Highway against Tito, checkpoint to checkpoint.'),
    'moonshine': ('Job  Moonshine Run (Earl)', 'Airboat to the island still, load the jugs, run them past the game warden to a buyer.'),
    'tracker': ('Job  The Tracker (Lou)', 'Over the Key West air station fence at night, a tracker on a Humvee, out unseen.'),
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
    out = os.path.join(ROOT, f'{mission}_sheet.jpg')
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
