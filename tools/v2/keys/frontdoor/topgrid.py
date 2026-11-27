# Overlay the yard frame G grid (yard.data.js coordinates) on the 'top' view of a front-door round.
#   python3 tools/v2/keys/frontdoor/topgrid.py <set>  -> docs/v2/shots/house_front_nov19/<set>_topgrid.png
# G -> world: a rotation of -65.55 deg (atan2 space) plus the shift that maps G eye (-7.703, -4.852) to world (-1015.296, 5179.403)
# (measured round f11). The top camera: 75 m over the door + 17 m south, fov 50 (vertical), north up.
import math
import sys

from PIL import Image, ImageDraw

SET = sys.argv[1]
D = "docs/v2/shots/house_front_nov19/"
im = Image.open(D + f"{SET}_top.png").convert("RGB")
W, H = im.size
A = math.radians(-65.55)
GE = (-7.703, -4.852)
WE = (-1015.296, 5179.403)
CAM = (-1012.880, 5179.426 + 17)
half = 75 * math.tan(math.radians(25))
ppm = (H / 2) / half


def g2px(gx, gz):
    dx = gx - GE[0]
    dz = gz - GE[1]
    wx = WE[0] + dx * math.cos(A) - dz * math.sin(A)
    wz = WE[1] + dx * math.sin(A) + dz * math.cos(A)
    return (W / 2 + (wx - CAM[0]) * ppm, H / 2 + (wz - CAM[1]) * ppm)


d = ImageDraw.Draw(im)
for v in range(-60, 61, 10):
    d.line([g2px(v, -60), g2px(v, 60)], fill=(255, 255, 0) if v == 0 else (255, 120, 0), width=1)
    d.line([g2px(-60, v), g2px(60, v)], fill=(0, 255, 255) if v == 0 else (0, 160, 255), width=1)
    for u in range(-60, 61, 20):
        d.text(g2px(v, u), f"{v},{u}", fill=(255, 255, 255))
im.save(D + f"{SET}_topgrid.png")
print(D + f"{SET}_topgrid.png")
