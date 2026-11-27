"""Compare sounds the way the mix hears them: level after index norm (loudest 100 ms), true peak after norm,
duration, time to fall 20 / 40 dB under the peak (the tail), spectral centroid and low / mid / high balance.
Usage: compare.py BANK_DIR KEY [KEY ...]   or   compare.py --files F1 F2 ..."""
import json
import os
import subprocess
import sys

import numpy as np
import pyloudnorm as pyln
from scipy.signal import resample_poly

SR = 48000
M100 = pyln.Meter(SR, block_size=0.1)


def decode(p):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def mmax(x):
    n = int(0.1 * SR)
    x = np.pad(x, (0, max(0, n - len(x))))
    return max((M100.integrated_loudness(x[i:i + n]) for i in range(0, len(x) - n + 1, int(0.02 * SR))),
               default=-120)


def stats(x, g=1.0):
    x = x * g
    e = 20 * np.log10(np.sqrt(np.convolve(x ** 2, np.ones(480) / 480, 'same')) + 1e-9)
    pk = int(np.argmax(e))
    after = e[pk:]
    t20 = (np.argmax(after < e[pk] - 20) if (after < e[pk] - 20).any() else len(after)) / SR
    t40 = (np.argmax(after < e[pk] - 40) if (after < e[pk] - 40).any() else len(after)) / SR
    s = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2
    f = np.fft.rfftfreq(len(x), 1 / SR)
    tot = s.sum() + 1e-12
    band = lambda a, b: 10 * np.log10(s[(f >= a) & (f < b)].sum() / tot + 1e-12)
    return dict(dur=len(x) / SR, m100=mmax(x), tp=20 * np.log10(np.abs(resample_poly(x, 4, 1)).max() + 1e-12),
                atk=pk / SR, t20=t20, t40=t40, cen=float((f * s).sum() / tot),
                lo=band(0, 150), mid=band(150, 2000), hi=band(2000, 24000))


def row(name, st):
    print(f"{name:40s} {st['dur']:5.2f}s m100 {st['m100']:6.1f} tp {st['tp']:6.1f} pk@{st['atk']:.3f} "
          f"t20 {st['t20']:.2f} t40 {st['t40']:.2f} cen {st['cen']:5.0f} lo {st['lo']:5.1f} mid {st['mid']:5.1f} "
          f"hi {st['hi']:5.1f}")


def main():
    if sys.argv[1] == '--files':
        for p in sys.argv[2:]:
            row(os.path.basename(p), stats(decode(p)))
        return
    d = sys.argv[1]
    idx = json.load(open(os.path.join(d, 'index.json')))
    for k in sys.argv[2:]:
        e = idx[k]
        for i, f in enumerate(e['files']):
            g = (e.get('gain') or 1) * (e.get('norm') or [1] * 99)[i]
            row(f'{k}/{f}', stats(decode(os.path.join(d, f)), g))


if __name__ == '__main__':
    main()
