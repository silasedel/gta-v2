"""Proof sheets for the cut points: the source waveform around each cue with the in point (green), the out point (red),
the end of the fade-in and the start of the fade-out (yellow) and the beat grid (gray ticks) marked.
Usage: python3 -I tools/v2/music/cut_waveforms.py <out dir> <cue> [<cue> ...]"""

import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_score as B  # noqa: E402

W, H, PAD = 1600, 360, 2.0
FONT = "/System/Library/Fonts/Supplemental/Arial.ttf"


def beats(path, t0, t1):
    p = subprocess.run(
        [sys.executable, "-I", os.path.join(os.path.dirname(os.path.abspath(__file__)), "beats.py"), path, str(t0), str(t1)],
        capture_output=True,
        text=True,
    )
    lines = p.stdout.strip().split("\n")
    out = []
    for tok in (lines[1].split() if len(lines) > 1 else []):
        out.append((float(tok.rstrip("*")), tok.endswith("*")))
    return lines[0] if lines else "", out


def sheet(out_dir, cid):
    folder, src, t0, t1, fin, fout, title, artist, lic, kbps = B.CUES[cid]
    path = str(B.SRC / src)
    if t1 is None:
        t1 = B.dur(path)
    a, b = max(0.0, t0 - PAD), t1 + PAD
    x = lambda t: int((t - a) / (b - a) * W)
    tempo, grid = beats(path, a, b)
    boxes = []
    for t, strong in grid:
        boxes.append("drawbox=x=%d:y=%d:w=1:h=%d:color=gray@%s:t=fill" % (x(t), H - 40 if not strong else H - 60, 40 if not strong else 60, "0.9" if strong else "0.5"))
    boxes.append("drawbox=x=0:y=0:w=%d:h=%d:color=black@0.55:t=fill" % (x(t0), H))
    boxes.append("drawbox=x=%d:y=0:w=%d:h=%d:color=black@0.55:t=fill" % (x(t1), W - x(t1), H))
    for t, c in ((t0, "lime"), (t0 + fin, "yellow"), (t1 - fout, "yellow"), (t1, "red")):
        boxes.append("drawbox=x=%d:y=0:w=2:h=%d:color=%s:t=fill" % (x(t), H, c))
    label = "%s   %s - %s   in %.2f s  out %.2f s  fade in %d ms  fade out %d ms   %s" % (cid, artist, title, t0, t1, fin * 1000, fout * 1000, tempo)
    dst = os.path.join(out_dir, cid + ".png")
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-ss", "%.3f" % a, "-t", "%.3f" % (b - a), "-i", path,
         "-filter_complex", "aformat=channel_layouts=mono,showwavespic=s=%dx%d:colors=0x4fc3f7:scale=sqrt,%s" % (W, H, ",".join(boxes)),
         "-frames:v", "1", dst],
        check=True,
    )
    # labels (this ffmpeg has no drawtext): Pillow
    from PIL import Image, ImageDraw, ImageFont

    im = Image.open(dst).convert("RGB")
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, 20)
    f2 = ImageFont.truetype(FONT, 17)
    d.rectangle([0, 0, W, 30], fill=(0, 0, 0))
    d.text((10, 5), label, font=f, fill=(255, 255, 255))
    d.text((x(t0) + 5, 36), "in %.2f" % t0, font=f2, fill=(120, 255, 120))
    d.text((x(t1) + 5, 36), "out %.2f" % t1, font=f2, fill=(255, 120, 120))
    d.text((10, H - 22), "gray ticks: beat grid (tall = strong)   yellow: fade ends", font=f2, fill=(200, 200, 200))
    im.save(dst)
    print(dst)


os.makedirs(sys.argv[1], exist_ok=True)
for cid in sys.argv[2:]:
    sheet(sys.argv[1], cid)
