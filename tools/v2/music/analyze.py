"""Listening analysis for the cutscene score (music_nov20): loudness, loudness range, tempo, brightness and a
loudness envelope per track, to choose tracks and cut points. Pure Python (no numpy), ffmpeg decodes.
Usage: python3 -I tools/v2/music/analyze.py <file> [<file> ...] > report.tsv
Columns: name, seconds, integrated LUFS, LRA, BPM, brightness (zero-crossing rate, higher = brighter),
envelope (one char per 2 s, relative short-term level: ' ' silent .. '9' loudest)."""

import array
import math
import re
import subprocess
import sys

SR = 8000
HOP = 256


def ebur(path):
    p = subprocess.run(
        ["ffmpeg", "-nostats", "-hide_banner", "-i", path, "-af", "ebur128", "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    tail = p.stderr[-1500:]
    i = re.search(r"I:\s+(-?[\d.]+) LUFS", tail)
    lra = re.search(r"LRA:\s+([\d.]+) LU", tail)
    return (float(i.group(1)) if i else 0.0, float(lra.group(1)) if lra else 0.0)


def pcm(path):
    p = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"],
        capture_output=True,
    )
    a = array.array("h")
    a.frombytes(p.stdout[: len(p.stdout) // 2 * 2])
    return a


def analyze(path):
    lufs, lra = ebur(path)
    x = pcm(path)
    n = len(x) // HOP
    en = []
    zc = 0
    for k in range(n):
        s = 0.0
        prev = x[k * HOP]
        for j in range(k * HOP, (k + 1) * HOP, 2):
            v = x[j]
            s += v * v
            if (v >= 0) != (prev >= 0):
                zc += 1
            prev = v
        en.append(s / (HOP / 2))
    loge = [math.log10(e + 1.0) for e in en]
    flux = [0.0] + [max(0.0, loge[i] - loge[i - 1]) for i in range(1, n)]
    fps = SR / HOP
    best, bpm = 0.0, 0.0
    m = sum(flux) / max(1, n)
    fl = [f - m for f in flux]
    for b10 in range(700, 1801, 5):
        b = b10 / 10
        lag = fps * 60 / b
        l0 = int(lag)
        fr = lag - l0
        acc = 0.0
        for i in range(0, n - l0 - 1, 2):
            acc += fl[i] * (fl[i + l0] * (1 - fr) + fl[i + l0 + 1] * fr)
        acc /= max(1, n - l0)
        if acc > best:
            best, bpm = acc, b
    w = int(fps * 2)
    env = []
    for k in range(0, n, w):
        seg = en[k : k + w]
        env.append(10 * math.log10(sum(seg) / max(1, len(seg)) + 1e-9))
    top = max(env) if env else 0
    chars = "".join(" " if top - e > 30 else str(max(0, min(9, int(9 - (top - e) / 2.5)))) for e in env)
    zcr = zc / max(1, len(x) / 2) * SR / 2
    return path.split("/")[-1].rsplit(".", 1)[0], len(x) / SR, lufs, lra, bpm, zcr, chars


for f in sys.argv[1:]:
    r = analyze(f)
    print("%s\t%.0f\t%.1f\t%.1f\t%.1f\t%.0f\t%s" % r, flush=True)
