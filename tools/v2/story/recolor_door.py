# Intro v2 prison: the library's old red cell door repainted in the cell block's worn institutional gray-blue.
# Red paint (saturated, red hue) becomes gray-blue at the same lightness; rust, grime and bare steel stay as they are,
# pulled a little toward neutral so the door does not read red-brown overall.
#   python3 tools/v2/story/recolor_door.py <BaseColor.png in> <BaseColor.png out>
import sys

import numpy as np
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255
r, g, b = im[..., 0], im[..., 1], im[..., 2]
hi = im.max(-1)
lo = im.min(-1)
sat = (hi - lo) / np.maximum(hi, 1e-4)
redness = np.clip((r - np.maximum(g, b)) / np.maximum(r, 1e-4), 0, 1)
paint_mask = np.clip((sat - 0.12) / 0.25, 0, 1) * np.clip((redness - 0.15) / 0.3, 0, 1)
lum = 0.299 * r + 0.587 * g + 0.114 * b
ref = np.median(lum[paint_mask > 0.8])
tint = np.array([0x58, 0x64, 0x6C], np.float32) / 255
k = 0.45 + 0.55 * np.clip(lum / ref, 0.0, 1.6)  # paint stays paint in the grime, only darker
paint = tint[None, None, :] * k[..., None]
out = im * (1 - paint_mask[..., None]) + paint * paint_mask[..., None]
out = out * 0.8 + lum[..., None] * 0.2
Image.fromarray(np.clip(out * 255, 0, 255).astype(np.uint8)).save(dst)
print('recolor', dst, 'paint share', round(float((paint_mask > 0.5).mean()), 3))
