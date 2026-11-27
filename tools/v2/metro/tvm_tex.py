# Southline metro ticket machine (Nov 20): textures for the user's train-ticket-machine.zip (unzipped into a scratch folder).
#   python3 -I tools/v2/metro/tvm_tex.py <unzipped>/textures <out dir>   then tvm_convert.py in Blender, then gltf-transform webp/dedup
# prepare the ticket machine textures: Southline screen over the source's station / card-brand screen, 2K maps
import sys
from PIL import Image, ImageDraw, ImageFont
src, out = sys.argv[1], sys.argv[2]
def font(sz, black=False):
    for f in (['/System/Library/Fonts/Supplemental/Arial Black.ttf'] if black else []) + ['/System/Library/Fonts/Supplemental/Arial Bold.ttf']:
        try:
            return ImageFont.truetype(f, sz)
        except Exception:
            pass
    return ImageFont.load_default()
b = Image.open(src + '/B.png').convert('RGB')
x0, y0, x1, y1 = 258, 254, 1176, 1106
d = ImageDraw.Draw(b)
w, h = x1 - x0, y1 - y0
d.rectangle((x0, y0, x1, y1), fill=(13, 20, 32))
# header gradient coral -> pink
for i in range(int(h * 0.2)):
    pass
for xx in range(w):
    t = xx / w
    col = (int(255), int(107 * (1 - t) + 95 * t), int(90 * (1 - t) + 168 * t))
    d.line((x0 + xx, y0, x0 + xx, y0 + int(h * 0.2)), fill=col)
d.ellipse((x0 + 30, y0 + 24, x0 + 30 + int(h * 0.14), y0 + 24 + int(h * 0.14)), fill=(24, 18, 42))
d.text((x0 + 30 + int(h * 0.07), y0 + 24 + int(h * 0.07)), 'S', font=font(90, True), fill=(255, 138, 90), anchor='mm')
d.text((x0 + 60 + int(h * 0.14), y0 + int(h * 0.1)), 'SOUTHLINE', font=font(96, True), fill=(24, 18, 42), anchor='lm')
d.text((x0 + 40, y0 + int(h * 0.29)), 'Tickets & Passes', font=font(62), fill=(238, 242, 246), anchor='lm')
rows = [('Single Ride', '$3.00'), ('Day Pass', '$10.00'), ('30-Day Pass', '$60.00'), ('Annual Pass', '$450.00')]
for k, (a, p) in enumerate(rows):
    yy = y0 + int(h * (0.42 + k * 0.12))
    d.rounded_rectangle((x0 + 36, yy - 42, x1 - 36, yy + 42), 14, fill=(32, 42, 58))
    d.text((x0 + 66, yy), a, font=font(50), fill=(238, 242, 246), anchor='lm')
    d.text((x1 - 66, yy), p, font=font(50), fill=(255, 210, 122), anchor='rm')
d.text((x0 + 40, y1 - 46), 'Touch to start  ·  Cash  ·  Card  ·  Contactless', font=font(36), fill=(159, 176, 194), anchor='lm')
b.save(out + '/B.png')
for f in 'AEMNR':
    Image.open(src + '/' + f + '.png').save(out + '/' + f + '.png')
for f in 'ABEMNR':
    im = Image.open(out + '/' + f + '.png')
    im = im.convert('RGB') if f != 'A' else im.convert('RGB')
    im.resize((2048, 2048), Image.LANCZOS).save(out + '/' + f + '.png', optimize=True)
print('ok')

# pass 2 (Nov 20): the card-brand icons under the card slot and the photo of real trains on the lower panel
def pass2(out):
    b = Image.open(out + '/B.png').convert('RGB')
    d = ImageDraw.Draw(b)
    # card icons -> a plain red plate with CARD / CASH
    d.rectangle((962, 1110, 1034, 1148), fill=(150, 34, 30))
    d.text((998, 1129), 'CARD  CASH', font=font(13), fill=(240, 232, 220), anchor='mm')
    # the lower panel: a Southline poster
    x0, y0, x1, y1 = 958, 1210, 1146, 1398
    for yy in range(y0, y1):
        t = (yy - y0) / (y1 - y0)
        d.line((x0, yy, x1, yy), fill=(int(255 - 30 * t), int(107 - 12 * t), int(90 + 70 * t)))
    d.ellipse((x0 + 54, y0 + 22, x0 + 134, y0 + 102), fill=(24, 18, 42))
    d.text((x0 + 94, y0 + 62), 'S', font=font(56, True), fill=(255, 138, 90), anchor='mm')
    d.text(((x0 + x1) // 2, y0 + 130), 'SOUTHLINE', font=font(28, True), fill=(24, 18, 42), anchor='mm')
    d.text(((x0 + x1) // 2, y0 + 160), 'Ride the line', font=font(18), fill=(24, 18, 42), anchor='mm')
    b.save(out + '/B.png')
    print('pass2 ok')


if len(sys.argv) > 3 and sys.argv[3] == 'pass2':
    pass2(out)
