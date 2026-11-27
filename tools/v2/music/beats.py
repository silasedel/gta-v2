"""Beat grid of a track region, to snap cut points to beats: onset flux on a 10 ms grid, tempo by autocorrelation
(70-180 BPM), phase by the strongest comb, then the beat times (strong ones marked *).
Usage: python3 -I tools/v2/music/beats.py <file> <start s> <end s>"""

import array
import math
import subprocess
import sys

SR, HOP = 8000, 80
path, t0, t1 = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
p = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t0), "-t", str(t1 - t0), "-i", path, "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"], capture_output=True)
x = array.array("h")
x.frombytes(p.stdout[: len(p.stdout) // 2 * 2])
n = len(x) // HOP
le = [math.log10(sum(v * v for v in x[k * HOP : (k + 1) * HOP]) / HOP + 1.0) for k in range(n)]
fl = [0.0] + [max(0.0, le[i] - le[i - 1]) for i in range(1, n)]
m = sum(fl) / max(1, n)
f0 = [v - m for v in fl]
best = (0, 0)
for b10 in range(700, 1801, 2):
    lag = 6000 / (b10 / 10)  # frames per beat (100 fps)
    acc = 0.0
    for k in (1, 2, 4):
        L = int(round(lag * k))
        acc += sum(f0[i] * f0[i + L] for i in range(0, n - L))
    if acc > best[0]:
        best = (acc, b10 / 10)
bpm = best[1]
per = 6000 / bpm
ph = max(range(int(per)), key=lambda q: sum(fl[int(round(q + j * per))] for j in range(int((n - q) / per)) if int(round(q + j * per)) < n))
beats = []
j = 0
while True:
    i = int(round(ph + j * per))
    if i >= n:
        break
    s = max(fl[max(0, i - 2) : i + 3])
    beats.append((t0 + i / 100, s))
    j += 1
top = sorted(s for _, s in beats)[int(len(beats) * 0.75)] if beats else 0
print("bpm %.1f  beat %.3f s" % (bpm, per / 100))
print("  ".join("%.2f%s" % (t, "*" if s >= top else "") for t, s in beats))
