"""Measure every source file: loudness, true peak, RMS envelope, head/tail silence, DC, noise floor,
clipping, spectral bandwidth. Usage: analyze.py OUT.json FILE..."""
import json
import subprocess
import sys

import numpy as np
import pyloudnorm as pyln
from scipy.signal import resample_poly

SR = 48000


def decode(path):
    ch = int(subprocess.run(
        ['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=channels',
         '-of', 'csv=p=0', path], capture_output=True, check=True, text=True).stdout.strip())
    raw = subprocess.run(
        ['ffmpeg', '-v', 'error', '-i', path, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'],
        capture_output=True,
        check=True,
    ).stdout
    x = np.frombuffer(raw, dtype=np.float32).astype(np.float64).reshape(-1, ch)
    return np.repeat(x, 2, axis=1) if ch == 1 else x


def db(x):
    return 20 * np.log10(np.maximum(x, 1e-9))


def envelope(m, win_s):
    w = int(win_s * SR)
    n = len(m) // w
    return np.sqrt(np.mean(m[: n * w].reshape(n, w) ** 2, axis=1))


def bandwidth(m):
    """Frequency below which 99.5 % of the energy sits (shows 24 kHz sources cut at 12 kHz)."""
    seg = m[: SR * 20]
    s = np.abs(np.fft.rfft(seg * np.hanning(len(seg)))) ** 2
    c = np.cumsum(s) / s.sum()
    f = np.fft.rfftfreq(len(seg), 1 / SR)
    return float(f[np.searchsorted(c, 0.995)]), float(np.sum(f * s) / s.sum())


def main():
    res = {}
    for path in sys.argv[2:]:
        name = path.rsplit('/', 1)[-1].rsplit('.', 1)[0]
        x = decode(path)
        m = x.mean(axis=1)
        meter = pyln.Meter(SR)
        lufs = meter.integrated_loudness(x) if len(x) > SR * 0.5 else float('nan')
        tp = db(np.abs(resample_poly(x, 4, 1, axis=0)).max())
        env = envelope(m, 0.05)
        envdb = db(env)
        floor = float(np.percentile(envdb, 5))
        pk = float(envdb.max())
        thr = max(floor + 6, pk - 50)
        above = np.where(envdb > thr)[0]
        head = above[0] * 0.05 if len(above) else 0
        tail = (len(envdb) - 1 - above[-1]) * 0.05 if len(above) else 0
        clip = int(np.sum(np.abs(x) > 0.995))
        lr = float(np.corrcoef(x[:, 0], x[:, 1])[0, 1]) if x[:, 0].std() > 0 else 1
        bw, cent = bandwidth(m)
        # coarse envelope for reading by eye: 0.25 s steps (1 s for long files)
        step = 0.25 if len(m) < SR * 25 else 1.0
        coarse = db(envelope(m, step))
        res[name] = dict(
            dur=round(len(m) / SR, 3),
            lufs=round(lufs, 1) if np.isfinite(lufs) else None,
            truePeak=round(float(tp), 2),
            rmsPeak50ms=round(pk, 1),
            peakAt=round(float(np.argmax(env) * 0.05), 2),
            floor=round(floor, 1),
            head=round(float(head), 2),
            tail=round(float(tail), 2),
            dc=round(float(m.mean()), 5),
            clipped=clip,
            lrCorr=round(lr, 3),
            bw995=round(bw),
            centroid=round(cent),
            envStep=step,
            env=[round(float(v), 1) for v in coarse],
        )
        r = res[name]
        print(
            f"{name:18s} {r['dur']:7.2f}s LUFS {(r["lufs"] or -99):6.1f} TP {r['truePeak']:6.2f} "
            f"pk50 {r['rmsPeak50ms']:6.1f}@{r['peakAt']:6.2f} floor {r['floor']:6.1f} "
            f"head {r['head']:5.2f} tail {r['tail']:5.2f} dc {r['dc']:+.4f} clip {clip:5d} "
            f"LR {r['lrCorr']:.2f} bw {r['bw995']:5d} cent {r['centroid']:5d}"
        )
    json.dump(res, open(sys.argv[1], 'w'), indent=1)


if __name__ == '__main__':
    main()
