# Everglades nov20: side-by-side sheet, the user's target (left) and the game shot (right), same height, labeled.
#   python3 sheet.py target.webp shot.png out.jpg
import sys
from PIL import Image, ImageDraw

tgt, shot, out = sys.argv[1:4]
H = 540
a = Image.open(tgt).convert('RGB')
b = Image.open(shot).convert('RGB')
a = a.resize((round(a.width * H / a.height), H))
b = b.resize((round(b.width * H / b.height), H))
sheet = Image.new('RGB', (a.width + b.width + 12, H + 34), (18, 20, 24))
sheet.paste(a, (0, 34))
sheet.paste(b, (a.width + 12, 34))
d = ImageDraw.Draw(sheet)
d.text((10, 10), 'TARGET (user)', fill=(230, 230, 230))
d.text((a.width + 22, 10), 'GAME  ' + shot.split('/')[-1], fill=(230, 230, 230))
sheet.save(out, quality=88)
