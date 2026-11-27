"""Per-frame description (50 ms): level, centroid, low / high share, and periodicity (voice / tone detector:
peak of the normalized autocorrelation between 2.5 and 12 ms lags, i.e. 80-400 Hz pitch). Usage: frames.py FILE [hop_s]"""
import subprocess
import sys

import numpy as np

SR = 48000


def main():
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    hop = int(float(sys.argv[2] if len(sys.argv) > 2 else 0.05) * SR)
    f = np.fft.rfftfreq(hop, 1 / SR)
    for i in range(0, len(x) - hop, hop):
        s = x[i:i + hop]
        lv = 20 * np.log10(np.sqrt(np.mean(s ** 2)) + 1e-9)
        if lv < -60:
            continue
        S = np.abs(np.fft.rfft(s * np.hanning(hop))) ** 2
        cen = (f * S).sum() / (S.sum() + 1e-12)
        lo = 10 * np.log10(S[f < 200].sum() / S.sum() + 1e-12)
        hi = 10 * np.log10(S[f > 3000].sum() / S.sum() + 1e-12)
        s0 = s - s.mean()
        ac = np.correlate(s0, s0, 'full')[hop - 1:]
        ac /= ac[0] + 1e-12
        a, b = int(0.0025 * SR), int(0.0125 * SR)
        k = a + int(np.argmax(ac[a:b]))
        print(f'{i / SR:5.2f} {lv:6.1f} dB cen {cen:5.0f} lo {lo:5.1f} hi {hi:5.1f} per {ac[k]:.2f} f0 {SR / k:4.0f}')


if __name__ == '__main__':
    main()
