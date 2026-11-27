#!/usr/bin/env python3
"""Contact sheets for Mari's part of intro v2 (panels 1-7), in the layout of intro2_sheet.py (Nico's part): each
storyboard panel's description next to the shots that answer it.

    python3 tools/v2/story/intro2_sheet_mari.py --part opening_prison|robbery [--out <jpg>]

opening_prison -> docs/v2/shots/intro2/sheet_opening_prison.jpg (shots: tools/v2/story/intro2-test.mjs),
robbery -> docs/v2/shots/intro2/sheet_robbery.jpg (shots: tools/v2/story/intro2-robbery-test.mjs).
"""
import argparse
import os

from PIL import Image, ImageDraw, ImageFont

DIR = 'docs/v2/shots/intro2'

OPENING_PRISON = [
    ('1  First encounter', 'Night, wet street, palms, police lights behind. Nico (white tee, stubble) and Mari (tank top, hair tied '
     'back) close by a car, talking low and tense.',
     ['p1_wide.png', 'p1_twoshot.png']),
    ('   Nico and Mari', 'Over-the-shoulder both ways, the police light on their faces; then the cut to prison.',
     ['p1_ots_mari.png', 'p1_close_mari.png']),
    ('2  Prison cell', 'Grey concrete-block cell, small barred window high up, metal bunk with a thin stained mattress, steel '
     'sink and toilet. Mari from behind; her cellmate (older woman, orange jumpsuit) on the lower bunk.',
     ['p2_cell_ots.png', 'p2_cell_play.png']),
    ('   Talk to the cellmate', 'Dolores close, then the reverse onto Mari; the guard opens the cell door.',
     ['p2_cell_dolores.png', 'p2_cell_mari.png']),
    ('   The cell (Nov 20)', 'Four beds on the left wall as you look in: Keisha and Rosa lie and talk, Dolores sits '
     'on hers. The steel door, the stainless toilet-sink, painted block, the towel on its bar.',
     ['cell_nov20/four_from_door.png', 'cell_nov20/four_overview.png']),
    ('3  Prison walk', 'Long corridor, grey steel cell doors both sides, fluorescent lights, a male guard (dark uniform, '
     'duty belt) walks ahead; follow him to the counselor.',
     ['p3_walk_start.png', 'p3_walk_dayroom.png']),
    ('   The cell block (Nov 20)', 'Steel cell doors in frames both sides, wall cameras, the solitary cells by the '
     'office (keypad doors), the dayroom table and its steel double door.',
     ['cell_nov20/after_corridor_east.png', 'cell_nov20/after_solitary.png']),
    ('4  Prison interview', 'Office: window with blinds, filing cabinets, framed palm picture, desk with notebook and mug. The '
     'counselor (woman, 50s, curly hair, glasses, lanyard). Over-the-shoulder shots.',
     ['p4_ots_counselor.png', 'p4_ots_mari.png']),
    ('   Into the flashback', 'The room, then the slow push-in on Mari as she starts to tell it.',
     ['p4_office_wide.png', 'p4_pushin.png']),
]

ROBBERY = [
    ('5  Coffee shop', 'Night after a shower, wet street: Mari leaves the cafe and looks across at the payday-loan shop.',
     ['p5_cafe_face.png', 'p5_cafe_ots.png']),
    ('5  Payday loan robbery', 'Small shop, PAYDAY LOANS on the wall, LOANS / CHECKS / CASH signs, counter with a glass '
     'partition, cash. The cashier (heavy-set, glasses, floral shirt) raises his hands. Aim, threaten, take the money.',
     ['p5_aim_hands_up.png', 'p5_threaten.png']),
    ('   Break free', 'A customer grabs her from behind: mash to break free.',
     ['p5_grabbed.png', 'p5_broke_free.png']),
    ('   Police arrive', 'She runs out as the first patrol cars pull up, lights on, red and blue on the wet street.',
     ['p5_police_arrive.png', 'p5_police_car.png']),
    ('6  Escape', 'Rooftops with AC units and parapets, palms and police cars on the street below; across the roofs, '
     'down through a building.',
     ['p6_on_the_roof.png', 'p6_roofs_ac_units.png']),
    ('   Lose the police', 'Down the stair house into the service alley; the stars drop; back toward the cafe.',
     ['p6_stair_house.png', 'p6_lost_them.png']),
    ('7  Arrest', 'Outside the cafe (red CAFE awning), patrol cars with lights; a female and a male officer cuff her from '
     'behind. The dye pack: red / pink dye on her and the bag.',
     ['p7_dye_face.png', 'p7_cuffed.png']),
    ('   Back to the counselor', 'The office again: consequences of the robbery, her hopes for release.',
     ['p7b_counselor.png', 'p7b_mari.png']),
]

PANELS = [
    ('4  Switch to Nico', 'Nico with his associates on the Keys coast; a small plane and a motorboat.',
     ['intro2.switchNico.dock.png', 'intro2.switchNico.dock_b.png']),
    ('8  Smuggling run', 'White center-console boat across turquoise water, a low single-engine plane ahead.',
     ['intro2.smuggling_0_follow.png', 'intro2.smuggling_1_away.png']),
    ('9  Collect packages', 'Wrapped bales floating in the sea; the radio call: an associate taken by a gang.',
     ['intro2.packages_0_collect.png', 'intro2.packages.radio.png']),
    ('10 Swamp infiltration', 'Dense swamp, moss-hung cypress / oak, tall grass, stilted shack, porch, warm lamp, armed men.',
     ['intro2.swamp.arrival.png', 'camp_porch.png']),
    ('11 Rescue', 'Firefight across the camp: muzzle flashes, rusty barrels, a weathered red / grey shack; the associate tied up.',
     ['camp_fight_1.png', 'camp_inside.png']),
    ('12 Seaplane escape', 'White and blue floatplane takes off from the water, spray, palms / stilt houses; fly home.',
     ['camp_dock.png', 'intro2.seaplane.liftoff.png']),
    ('   Job done, home', 'Paid on the dock at sunset; night at Nico\'s house, free roam.',
     ['intro2.seaplane.paid.png', 'intro2.home.night.png']),
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--part', default='nico', choices=['nico', 'opening_prison', 'robbery'])
    ap.add_argument('--out', default=None)
    a = ap.parse_args()
    panels = {'nico': PANELS, 'opening_prison': OPENING_PRISON, 'robbery': ROBBERY}[a.part]
    out = a.out or os.path.join(DIR, 'sheet_%s.jpg' % a.part)
    tw, th = 560, 315
    pad = 12
    text_w = 420
    rows = len(panels)
    W = text_w + 2 * (tw + pad) + pad
    H = rows * (th + pad) + pad
    sheet = Image.new('RGB', (W, H), (18, 18, 20))
    d = ImageDraw.Draw(sheet)
    try:
        big = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', 26)
        small = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 18)
    except OSError:
        big = small = ImageFont.load_default()
    for r, (title, desc, files) in enumerate(panels):
        y = pad + r * (th + pad)
        d.text((pad, y + 6), title, fill=(255, 210, 120), font=big)
        # wrap the description
        words, line, ly = desc.split(), '', y + 48
        for w in words:
            if d.textlength(line + ' ' + w, font=small) > text_w - 2 * pad:
                d.text((pad, ly), line, fill=(220, 220, 220), font=small)
                line, ly = w, ly + 24
            else:
                line = (line + ' ' + w).strip()
        d.text((pad, ly), line, fill=(220, 220, 220), font=small)
        for k, f in enumerate(files):
            x = text_w + pad + k * (tw + pad)
            p = os.path.join(DIR, f)
            if os.path.exists(p):
                im = Image.open(p).convert('RGB').resize((tw, th))
                sheet.paste(im, (x, y))
            else:
                d.rectangle([x, y, x + tw, y + th], outline=(90, 90, 90))
                d.text((x + 10, y + 10), 'missing: ' + f, fill=(200, 80, 80), font=small)
    sheet.save(out, quality=88)
    print(out)


if __name__ == '__main__':
    main()
