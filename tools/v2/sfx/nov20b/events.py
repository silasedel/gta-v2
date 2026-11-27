"""Per-event levels in a rendered mix (src/audio/mixtest.html via mixrun.mjs): for each [label, t0, t1] the loudest 400 ms
(momentary, K-weighted), the loudest 100 ms and the true peak inside the window; plus clicks: the largest sample step
in the window against the window's 99.9th percentile step.
Usage: events.py WAV 'label:t0:t1' ..."""
import sys

import numpy as np
import pyloudnorm as pyln
from scipy.io import wavfile
from scipy.signal import resample_poly


def mmax(x, sr, w):
    m = pyln.Meter(sr, block_size=w)
    n = int(w * sr)
    v = [m.integrated_loudness(x[i:i + n]) for i in range(0, max(1, len(x) - n), int(0.02 * sr))]
    v = [a for a in v if np.isfinite(a)]
    return max(v) if v else -120


def main():
    sr, x = wavfile.read(sys.argv[1])
    x = x.astype(np.float64) / 32768
    for spec in sys.argv[2:]:
        lab, a, b = spec.split(':')
        seg = x[int(float(a) * sr):int(float(b) * sr)]
        tp = 20 * np.log10(np.abs(resample_poly(seg, 4, 1, axis=0)).max() + 1e-12)
        d = np.abs(np.diff(seg, axis=0)).max(axis=1)
        click = d.max() / (np.percentile(d, 99.9) + 1e-9)
        print(f'{lab:28s} {a:>5s}-{b:<5s} mom400 {mmax(seg, sr, 0.4):6.1f}  max100 {mmax(seg, sr, 0.1):6.1f}  '
              f'TP {tp:6.2f}  step/p99.9 {click:4.1f}')


if __name__ == '__main__':
    main()
