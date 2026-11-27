"""Listen by analysis: 10 ms envelope, onsets (spectral flux peaks), and per-event band energy.
Usage: onsets.py FILE [START END]"""
import subprocess
import sys

import numpy as np

SR = 48000


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64).reshape(-1, 2)


def main():
    x = decode(sys.argv[1])
    a = float(sys.argv[2]) if len(sys.argv) > 2 else 0
    b = float(sys.argv[3]) if len(sys.argv) > 3 else len(x) / SR
    x = x[int(a * SR):int(b * SR)]
    m = x.mean(axis=1)
    hop, win = int(0.01 * SR), int(0.02 * SR)
    n = (len(m) - win) // hop
    frames = np.stack([m[i * hop:i * hop + win] * np.hanning(win) for i in range(n)])
    S = np.abs(np.fft.rfft(frames, axis=1))
    f = np.fft.rfftfreq(win, 1 / SR)
    rms = 20 * np.log10(np.sqrt(np.mean(frames ** 2, axis=1)) + 1e-9)
    flux = np.r_[0, np.sum(np.maximum(0, np.diff(np.log1p(S * 10), axis=0)), axis=1)]
    thr = np.median(flux) + 2.5 * np.std(flux)
    bands = [(0, 150), (150, 600), (600, 2500), (2500, 8000), (8000, 24000)]
    print('env 10ms (dB):')
    print(' '.join(f'{v:.0f}' for v in rms))
    print('onsets (t, flux, rms, centroid, band dB lo..hi):')
    last = -1
    for i in range(1, n - 1):
        if flux[i] > thr and flux[i] >= flux[i - 1] and flux[i] >= flux[i + 1] and i - last > 4:
            last = i
            seg = S[i:i + 8].sum(axis=0) ** 2
            cen = float(np.sum(f * seg) / (seg.sum() + 1e-12))
            be = [10 * np.log10(seg[(f >= lo) & (f < hi)].sum() + 1e-12) for lo, hi in bands]
            mx = max(be)
            print(f'  {a + i * 0.01:6.2f}s flux {flux[i]:6.1f} rms {rms[i + 2]:6.1f} cen {cen:6.0f} '
                  + ' '.join(f'{v - mx:5.0f}' for v in be))


if __name__ == '__main__':
    main()
