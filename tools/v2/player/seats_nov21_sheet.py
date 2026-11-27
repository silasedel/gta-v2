#!/usr/bin/env python3
"""Before / after contact sheets for the Nov 21 seating check (tools/v2/player/seats_nov21.mjs).
   python3 tools/v2/player/seats_nov21_sheet.py -> docs/v2/shots/seats_nov21/sheets/*.jpg"""
import os
from PIL import Image, ImageDraw

ROOT = 'docs/v2/shots/seats_nov21'
OUT = os.path.join(ROOT, 'sheets')
W, H = 420, 262


def tile(path, label):
    if os.path.exists(path):
        im = Image.open(path).convert('RGB').resize((W, H))
    else:
        im = Image.new('RGB', (W, H), (40, 40, 40))
        label += ' (not shot)'
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W, 18], fill=(0, 0, 0))
    d.text((6, 3), label, fill=(255, 230, 80))
    return im


def sheet(name, rows):
    """rows: [(title, file)] -> a two-column sheet, before left, after right"""
    s = Image.new('RGB', (W * 2, H * len(rows)), (20, 20, 20))
    for i, (title, f) in enumerate(rows):
        s.paste(tile(os.path.join(ROOT, 'before', f), 'BEFORE  ' + title), (0, i * H))
        s.paste(tile(os.path.join(ROOT, 'after', f), 'AFTER  ' + title), (W, i * H))
    os.makedirs(OUT, exist_ok=True)
    s.save(os.path.join(OUT, name), quality=86)
    print(os.path.join(OUT, name))


sheet('boats_before_after.jpg', [
    ('console (intro boat) side', 'boat_console_side.jpg'),
    ('console front', 'boat_console_front.jpg'),
    ('console driving, wheel turned', 'boat_console_drive_front.jpg'),
    ('skiff side', 'boat_skiff_side.jpg'),
    ('cruiser side', 'boat_cruiser_side.jpg'),
    ('police side', 'boat_police_side.jpg'),
])
sheet('cars_headroom_before_after.jpg', [
    ('super5 side', 'car_super5_nico_side.jpg'),
    ('super5 front', 'car_super5_nico_front.jpg'),
    ('suv15 side', 'car_suv15_nico_side.jpg'),
    ('suv15 front', 'car_suv15_nico_front.jpg'),
])
sheet('cars_steering_before_after.jpg', [
    ('sedan1 driving, wheel turned', 'car_sedan1_nico_drive_front.jpg'),
    ('sedan10 driving', 'car_sedan10_nico_drive_front.jpg'),
    ('suv9 driving', 'car_suv9_nico_drive_front.jpg'),
    ('coupe2 driving', 'car_coupe2_nico_drive_front.jpg'),
    ('police1 driving', 'car_police1_nico_drive_front.jpg'),
])
sheet('cars_reexported_before_after.jpg', [
    ('sedan8 side', 'car_sedan8_nico_side.jpg'),
    ('suv4 side', 'car_suv4_nico_side.jpg'),
    ('conv1 front', 'car_conv1_nico_front.jpg'),
    ('van7 side', 'car_van7_nico_side.jpg'),
    ('truck10 side', 'car_truck10_nico_side.jpg'),
    ('suv13 side', 'car_suv13_nico_side.jpg'),
])
sheet('cars_npc_before_after.jpg', [
    ('sedan2 NPC driver', 'car_sedan2_npc_side.jpg'),
    ('suv2 NPC driver', 'car_suv2_npc_side.jpg'),
    ('van6 NPC driver', 'car_van6_npc_side.jpg'),
    ('hatch1 NPC driver', 'car_hatch1_npc_side.jpg'),
])
