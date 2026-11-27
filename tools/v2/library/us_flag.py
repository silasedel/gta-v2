# The US flag (50 stars, 13 stripes, official proportions 1.9 : 1) as a PNG, for the police stations' flagpole: the Nov 21
# inbox flag (world-war-2-usa-flag-animation.zip) is the 48-star WWII flag.   python3 us_flag.py out.png [width]
import sys, math
from PIL import Image, ImageDraw

out = sys.argv[1]
W = int(sys.argv[2]) if len(sys.argv) > 2 else 1024
H = round(W / 1.9)
RED, WHITE, BLUE = (178, 34, 52), (255, 255, 255), (60, 59, 110)
im = Image.new('RGB', (W, H), WHITE)
d = ImageDraw.Draw(im)
sh = H / 13
for i in range(13):
    if i % 2 == 0:
        d.rectangle([0, round(i * sh), W, round((i + 1) * sh)], fill=RED)
cw, ch = round(W * 0.76 / 1.9), round(sh * 7)
d.rectangle([0, 0, cw, ch], fill=BLUE)
r = sh * 0.616 / 2 * 1.0  # star outer radius: diameter 0.0616 of the hoist


def star(cx, cy, R):
    pts = []
    for k in range(10):
        a = -math.pi / 2 + k * math.pi / 5
        rr = R if k % 2 == 0 else R * 0.382
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    d.polygon(pts, fill=WHITE)


E, F, G_, Hh = ch / 10, ch / 10, cw / 12, cw / 12
R = H * 0.0616 / 2
for row in range(9):
    n = 6 if row % 2 == 0 else 5
    for col in range(n):
        x = G_ + (col * 2 + (0 if row % 2 == 0 else 1)) * Hh
        y = E + row * F
        star(x, y, R)
im.save(out)
print('FLAG', out, W, H)
