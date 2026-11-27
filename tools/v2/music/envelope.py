"""Fine loudness envelope of one track to place cut points: RMS dB per step (default 0.5 s) between two times,
plus the strongest onsets (sudden level jumps: drops, hits, downbeats after a break).
Usage: python3 -I tools/v2/music/envelope.py <file> <start s> <end s> [step s]"""

import array
import math
import subprocess
import sys

SR = 8000
path, t0, t1 = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
step = float(sys.argv[4]) if len(sys.argv) > 4 else 0.5
p = subprocess.run(
    ["ffmpeg", "-v", "error", "-ss", str(t0), "-t", str(t1 - t0), "-i", path, "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"],
    capture_output=True,
)
x = array.array("h")
x.frombytes(p.stdout[: len(p.stdout) // 2 * 2])
n = int(SR * step)
rows = []
for k in range(0, len(x) - n + 1, n):
    s = sum(v * v for v in x[k : k + n]) / n
    rows.append(10 * math.log10(s / 32768.0**2 + 1e-12))
line = []
for i, db in enumerate(rows):
    line.append("%6.1f:%5.1f" % (t0 + i * step, db))
for i in range(0, len(line), 8):
    print("  ".join(line[i : i + 8]))
# onsets on a 50 ms grid
h = int(SR * 0.05)
en = [10 * math.log10(sum(v * v for v in x[k : k + h]) / h / 32768.0**2 + 1e-12) for k in range(0, len(x) - h + 1, h)]
jumps = []
for i in range(4, len(en)):
    jumps.append((en[i] - max(en[i - 4 : i]), t0 + i * 0.05))
jumps.sort(reverse=True)
print("onsets:", ", ".join("%.2fs(+%.0fdB)" % (t, d) for d, t in sorted(jumps[:10], key=lambda j: j[1])))
