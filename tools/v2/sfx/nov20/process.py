"""Turn the Nov 20 downloads into game assets: trim, declip, EQ, seamless loops, loudness, Ogg Opus.

Usage: process.py SRC_DIR OUT_ROOT RECORDS.json [only-key ...]
SRC_DIR holds the copied sources (short names), OUT_ROOT is public/assets/audio.
Each spec below says where a cut comes from and what it becomes; RECORDS.json gets the measured
levels, loop points and seam checks for index.json and the report.
"""
import json
import os
import subprocess
import sys
import tempfile

import numpy as np
import pyloudnorm as pyln
from scipy.interpolate import CubicSpline
from scipy.io import wavfile
from scipy.signal import butter, correlate, resample_poly, sosfiltfilt

SR = 48000
METER = pyln.Meter(SR)
METER100 = pyln.Meter(SR, block_size=0.1)


# ---------- io ----------
def decode(path):
    """Decode at its own channel count (ffmpeg's mono->stereo upmix is -3 dB, the browser's is not); mono
    comes back duplicated into two columns."""
    ch = int(subprocess.run(
        ['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=channels',
         '-of', 'csv=p=0', path],
        capture_output=True, check=True, text=True,
    ).stdout.strip())
    raw = subprocess.run(
        ['ffmpeg', '-v', 'error', '-i', path, '-ac', str(min(ch, 2)), '-ar', str(SR), '-f', 'f32le', '-'],
        capture_output=True,
        check=True,
    ).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64).reshape(-1, min(ch, 2))
    return np.repeat(x, 2, axis=1) if x.shape[1] == 1 else x


def pick_channels(x, chan):
    """'M' mono sum, 'L' / 'R' one mic (the sum cancels or combs), 'S' keep stereo."""
    if chan == 'M':
        return x.mean(axis=1)
    if chan == 'L':
        return x[:, 0].copy()
    if chan == 'R':
        return x[:, 1].copy()
    return x.copy()


def encode(y, out, kbps):
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as fh:
        tmp = fh.name
    wavfile.write(tmp, SR, y.astype(np.float32))
    subprocess.run(
        ['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-c:a', 'libopus', '-b:a', f'{kbps}k',
         '-vbr', 'on', '-compression_level', '10', '-ar', '48000', out],
        check=True,
    )
    os.unlink(tmp)


# ---------- measures ----------
def mono(y):
    return y if y.ndim == 1 else y.mean(axis=1)


def lufs_integrated(y):
    v = METER.integrated_loudness(y if y.ndim == 1 else y)
    return float(v) if np.isfinite(v) else -120.0


def momentary_max(y):
    """Max K-weighted loudness over 100 ms windows: the same measure as audio-clean's normalize.py."""
    x = mono(y)
    n = int(0.1 * SR)
    if len(x) < n:
        x = np.pad(x, (0, n - len(x)))
    best = -120.0
    for i in range(0, len(x) - n + 1, int(0.02 * SR)):
        v = METER100.integrated_loudness(x[i:i + n])
        if np.isfinite(v):
            best = max(best, v)
    return float(best)


def true_peak(y):
    up = resample_poly(y, 4, 1, axis=0)
    return float(20 * np.log10(np.abs(up).max() + 1e-12))


def env_db(x, win_s=0.01):
    x = mono(x)
    w = int(win_s * SR)
    n = len(x) // w
    return 20 * np.log10(np.sqrt(np.mean(x[: n * w].reshape(n, w) ** 2, axis=1)) + 1e-9)


# ---------- processing steps ----------
def declip(x, thr=0.985):
    """Rebuild hard-clipped crests with a cubic through the samples around each clipped run."""
    def fix(c):
        c = c.copy()
        lim = thr * np.abs(c).max()
        bad = np.abs(c) >= lim
        if bad.sum() < 3:
            return c, 0
        idx = np.where(bad)[0]
        runs = np.split(idx, np.where(np.diff(idx) > 1)[0] + 1)
        fixed = 0
        for r in runs:
            if len(r) < 2:
                continue
            a, b = r[0], r[-1]
            lo, hi = max(0, a - 6), min(len(c), b + 7)
            keep = np.r_[np.arange(lo, a), np.arange(b + 1, hi)]
            if len(keep) < 4:
                continue
            cs = CubicSpline(keep, c[keep])
            c[a:b + 1] = cs(np.arange(a, b + 1))
            fixed += len(r)
        return c, fixed

    if x.ndim == 1:
        return fix(x)
    l, fl = fix(x[:, 0])
    r, fr = fix(x[:, 1])
    return np.stack([l, r], axis=1), fl + fr


def filt(x, kind, f, order=2):
    sos = butter(order, f, btype=kind, fs=SR, output='sos')
    return sosfiltfilt(sos, x, axis=0)


def fade(y, fin, fout):
    """Equal-power (sine) fade in and out, in seconds."""
    y = y.copy()
    n = len(y)
    a = min(n, int(fin * SR))
    b = min(n, int(fout * SR))
    if a > 0:
        g = np.sin(np.linspace(0, np.pi / 2, a))
        y[:a] = (y[:a].T * g).T
    if b > 0:
        g = np.cos(np.linspace(0, np.pi / 2, b))
        y[n - b:] = (y[n - b:].T * g).T
    return y


def cut(x, a, b):
    return x[int(a * SR):int(b * SR)]


def extend_sustain(x, s0, s1, target_len):
    """Lengthen a steady buzz: repeat its sustain [s0, s1] with 60 ms period-matched crossfades."""
    a, b = int(s0 * SR), int(s1 * SR)
    head, sus, tail = x[:a], x[a:b], x[b:]
    xf = int(0.06 * SR)
    out = sus.copy()
    while len(head) + len(out) + len(tail) < target_len * SR:
        # place the next copy where its first 60 ms best matches the running end (phase continuity)
        ref = out[-xf:]
        c = correlate(sus[: xf * 3], ref, mode='valid')
        k = int(np.argmax(c))
        nxt = sus[k:]
        g = np.linspace(0, 1, xf)
        blend = out[-xf:] * (1 - g) + nxt[:xf] * g
        out = np.concatenate([out[:-xf], blend, nxt[xf:]])
    # into the natural release: crossfade the last sustain into the original release start
    g = np.linspace(0, 1, xf)
    rel = np.concatenate([x[b - xf:b], tail])
    out[-xf:] = out[-xf:] * (1 - g) + rel[:xf] * g
    return np.concatenate([head, out, rel[xf:]])


# ---------- loops ----------
def quiet_start(x, a, span=1.5):
    """Sparse beds (frogs): move the loop start to the quietest 100 ms near a, between calls."""
    m = mono(x)
    e = env_db(m[int(max(0, a - span) * SR):int((a + span) * SR)], 0.1)
    return max(0, a - span) + float(np.argmin(e)) * 0.1 + 0.05


def find_loop(x, a, lmin, lmax, tmpl=0.03, ewin=0.4, quiet=False):
    """Best loop length n (samples) for a loop starting at a (s).

    Score = waveform match of the 30 ms after the cut point with the 30 ms after the start (normalized
    cross-correlation, so tonal engines line up in phase), minus the level and spectral-tilt jump between
    the 0.4 s after the start and after the cut (so slow swells like a prop's beating line up too)."""
    m = mono(x)
    a0 = int(a * SR)
    t = int(tmpl * SR)
    lo, hi = int(lmin * SR), int(lmax * SR)
    T = m[a0:a0 + t]
    region = m[a0 + lo:a0 + hi + t]
    num = correlate(region, T, mode='valid')
    e = np.cumsum(np.r_[0, region ** 2])
    den = np.sqrt((e[t:] - e[:-t]) * np.sum(T ** 2)) + 1e-12
    c = num / den[: len(num)]
    # candidate peaks: best of every 5 ms block
    blk = int(0.005 * SR)
    cand = []
    for i in range(0, len(c) - blk, blk):
        j = i + int(np.argmax(c[i:i + blk]))
        cand.append((c[j], j))
    cand.sort(reverse=True)
    cand = cand[:400]
    ew = int(ewin * SR)

    def feats(s):
        seg = m[s:s + ew]
        lvl = 10 * np.log10(np.mean(seg ** 2) + 1e-12)
        hf = filt(seg, 'high', 2000)
        tilt = 10 * np.log10((np.mean(hf ** 2) + 1e-12) / (np.mean(seg ** 2) + 1e-12))
        return lvl, tilt

    l0, t0 = feats(a0)
    qseg = m[a0 - int(0.05 * SR):a0 + int(0.05 * SR)]
    qref = 10 * np.log10(np.mean(qseg ** 2) + 1e-12)
    best = None
    for cv, j in cand:
        n = lo + j
        if a0 + n + ew > len(m):
            continue
        l1, t1 = feats(a0 + n)
        score = cv - 0.12 * abs(l1 - l0) - 0.08 * abs(t1 - t0)
        if quiet:
            # cut between calls: the 100 ms at the cut must be as quiet as the start
            seg = m[a0 + n - int(0.05 * SR):a0 + n + int(0.05 * SR)]
            q = 10 * np.log10(np.mean(seg ** 2) + 1e-12) - qref
            score -= 0.05 * max(0.0, q)
        if best is None or score > best[0]:
            best = (score, n, cv, l1 - l0, t1 - t0)
    return best


def make_loop(x, a, n, xf_s):
    """Loop = x[a : a+n]; its first xf samples cross-fade from the material that follows the cut into the
    real start, so the wrap (end -> start) is the recording's own continuation: no click by construction.
    Equal-gain for coherent (well-matched) material, equal-power for noise."""
    a0 = int(a * SR)

    def corr_at(xs):
        k = int(xs * SR)
        m1, m2 = mono(x[a0:a0 + k]), mono(x[a0 + n:a0 + n + k])
        return float(np.dot(m1, m2) / (np.sqrt(np.dot(m1, m1) * np.dot(m2, m2)) + 1e-12))

    # coherent material (an engine's harmonics lined up in phase): the longest fade that stays in phase,
    # equal-gain; otherwise the full fade, equal-power
    coherent = [xs for xs in (0.4, 0.25, 0.15, 0.1, 0.06) if xs <= xf_s and corr_at(xs) > 0.6]
    if coherent:
        xf_s = coherent[0]
    xf = int(xf_s * SR)
    body = x[a0:a0 + n].copy()
    cont = x[a0 + n:a0 + n + xf]
    if len(cont) < xf:
        raise ValueError('not enough material after the loop end for the cross-fade')
    corr = corr_at(xf_s)
    ph = np.linspace(0, np.pi / 2, xf)
    if corr > 0.6:
        gi, go = np.linspace(0, 1, xf), np.linspace(1, 0, xf)
        shape = 'equal-gain'
    else:
        gi, go = np.sin(ph), np.cos(ph)
        shape = 'equal-power'
    body[:xf] = (body[:xf].T * gi + cont.T * go).T
    return body, corr, shape, xf_s


def seam_check(y):
    """Play the loop twice and compare the level step across the wrap with the file's own steps."""
    e = env_db(np.concatenate([y, y], axis=0), 0.01)
    k = len(env_db(y, 0.01))
    d = np.abs(np.diff(e))
    seam = float(max(d[k - 2:k + 1]))
    p95 = float(np.percentile(d, 95))
    p50 = float(np.percentile(d, 50))
    # sample step at the wrap vs the typical sample-to-sample step
    m = mono(y)
    wrap = float(abs(m[0] - m[-1]))
    typ = float(np.percentile(np.abs(np.diff(m)), 99))
    # level of the 0.5 s either side of the wrap (a fade dip or bump would show here)
    h = int(0.5 * SR)
    lv_end = 10 * np.log10(np.mean(m[-h:] ** 2) + 1e-12)
    lv_start = 10 * np.log10(np.mean(m[:h] ** 2) + 1e-12)
    return dict(
        seamStepDb=round(seam, 2),
        stepP50Db=round(p50, 2),
        stepP95Db=round(p95, 2),
        wrapSample=round(wrap, 4),
        sampleStepP99=round(typ, 4),
        halfSecondLevelsDb=[round(lv_end, 1), round(lv_start, 1)],
        ok=bool(seam <= max(p95, 1.0) and wrap <= typ * 1.5),
    )


def pseudo_stereo(y):
    """A mono bed made wide: the right channel is the same seamless loop rotated by half its length."""
    return np.stack([y, np.roll(y, len(y) // 2)], axis=1)


# ---------- the specs ----------
# chan: M / L / R / S; ops: list of (op, args); kind: oneshot | loop; tgt: LUFS target (integrated for loops,
# loudest 100 ms for one-shots); kbps; tp: max true peak of the file itself
SPECS = [
    # explosions (combat bank, guns / explosions target -10)
    dict(key='explosion_car', file='combat/explosion_car_01.ogg', src='explosion_debris', chan='M',
         ops=[('declip',), ('hp', 22), ('cut', 0.0, 2.9), ('fade', 0.002, 0.35)], kind='oneshot',
         tgt=-10, kbps=96, what='car explosion, close, with metal debris'),
    dict(key='explosion_car', file='combat/explosion_car_02.ogg', src='explosion_plain', chan='M',
         ops=[('declip',), ('hp', 22), ('cut', 0.0, 2.9), ('fade', 0.002, 0.35)], kind='oneshot',
         tgt=-10, kbps=96, what='car explosion body, darker, no debris (the game adds debris)'),
    dict(key='explosion_distant', file='combat/explosion_distant_01.ogg', src='explosion_01', chan='M',
         ops=[('hp', 20), ('declip',), ('lp', 1600, 4), ('cut', 0.15, 7.4), ('fade', 0.01, 1.4)],
         kind='oneshot', tgt=-10, kbps=64,
         what='distant blast, long rumble (source clipped: low-passed, which also hides it)'),
    dict(key='explosion_distant', file='combat/explosion_distant_02.ogg', src='explosion_plain', chan='M',
         ops=[('declip',), ('hp', 20), ('lp', 1100, 4), ('cut', 0.0, 2.9), ('fade', 0.01, 0.5)],
         kind='oneshot', tgt=-10, kbps=64, what='distant blast, short'),
    # crashes
    dict(key='crash_heavy', file='vehicles/crash_heavy_06.ogg', src='car_crash', chan='M',
         ops=[('hp', 30), ('cut', 0.0, 2.1), ('fade', 0.001, 0.3)], kind='oneshot', tgt=-15, kbps=96,
         what='car crash, full: impact, crunch, settling parts'),
    dict(key='crash_medium', file='vehicles/crash_medium_06.ogg', src='car_crash', chan='M',
         ops=[('hp', 40), ('cut', 0.0, 0.62), ('fade', 0.001, 0.22)], kind='oneshot', tgt=-15,
         kbps=96, what='car crash, the impact only'),
    # fire
    dict(key='fire_car_loop', file='vehicles/fire_car_loop_01.ogg', src='fire', chan='M',
         ops=[('hp', 40)], kind='loop', loop=(0.3, 13.2, 14.4, 0.6), tgt=-20, kbps=64,
         what='fire roaring and crackling'),
    # engine starts
    dict(key='old_start', file='vehicles/old_start_01.ogg', src='weak_start', chan='M',
         ops=[('hp', 35), ('cut', 1.0, 7.2), ('fade', 0.01, 1.8)], kind='oneshot', tgt=-17, kbps=64,
         what='tired engine: long crank, catches rough'),
    dict(key='old_start', file='vehicles/old_start_02.ogg', src='weak_start', chan='M',
         ops=[('hp', 35), ('cut', 0.0, 6.4), ('fade', 0.005, 1.8)], kind='oneshot', tgt=-17, kbps=64,
         what='tired engine: two starter clicks, crank, catches'),
    dict(key='crank_fail', file='vehicles/crank_fail_01.ogg', src='weak_start', chan='M',
         ops=[('hp', 35), ('cut', 0.0, 2.17), ('fade', 0.005, 0.09)], kind='oneshot', tgt=-17, kbps=64,
         what='starter clicks and a crank that does not catch'),
    dict(key='crank_fail', file='vehicles/crank_fail_02.ogg', src='weak_start', chan='M',
         ops=[('hp', 35), ('cut', 1.04, 2.17), ('fade', 0.005, 0.09)], kind='oneshot', tgt=-17, kbps=64,
         what='a short crank that does not catch'),
    dict(key='diesel_start', file='vehicles/diesel_start_04.ogg', src='diesel_start', chan='L',
         ops=[('hp', 30), ('seg', 0, 4.6), ('fade', 0.004, 1.6)], kind='oneshot', tgt=-17, kbps=64,
         what='diesel start, take 1'),
    dict(key='diesel_start', file='vehicles/diesel_start_05.ogg', src='diesel_start', chan='L',
         ops=[('hp', 30), ('seg', 1, 4.6), ('fade', 0.004, 1.6)], kind='oneshot', tgt=-17, kbps=64,
         what='diesel start, take 2'),
    dict(key='diesel_start', file='vehicles/diesel_start_06.ogg', src='diesel_start', chan='L',
         ops=[('hp', 30), ('seg', 3, 4.6), ('fade', 0.004, 1.6)], kind='oneshot', tgt=-17, kbps=64,
         what='diesel start, take 4'),
    dict(key='v12_start', file='vehicles/v12_start_01.ogg', src='lambo_rev', chan='M',
         ops=[('hp', 25), ('cut', 0.3, 7.0), ('fade', 0.02, 2.2)], kind='oneshot', tgt=-17, kbps=96,
         what='supercar: starter, catch, one big rev, settles to idle'),
    dict(key='v12_blip', file='vehicles/v12_blip_01.ogg', src='lambo_rev', chan='M',
         ops=[('hp', 25), ('cut', 1.08, 3.6), ('fade', 0.035, 1.1)], kind='oneshot', tgt=-17, kbps=96,
         what='supercar: one throttle blip from idle and back (the rev without the starter)'),
    # aircraft
    dict(key='prop_start', file='vehicles/prop_start_01.ogg', src='prop_start', chan='L',
         ops=[('hp', 30), ('cut', 0.9, 9.4), ('fade', 0.05, 2.2)], kind='oneshot', tgt=-17, kbps=64,
         what='prop plane: starter, catch, runs up'),
    dict(key='prop_cruise', file='vehicles/prop_cruise.ogg', src='prop_loop', chan='M',
         ops=[('hp', 35)], kind='loop', loop=(10.0, 19.0, 27.0, 0.8), tgt=-20, kbps=64,
         what='single-engine prop at cruise', meta=dict(f0=100.0)),
    dict(key='prop_flyby', file='ambience/prop_flyby_01.ogg', src='prop_flyby_close', chan='M',
         ops=[('hp', 35), ('cut', 0.0, 15.05), ('fade', 0.6, 1.6)], kind='oneshot', tgt=-19, kbps=64,
         what='prop plane passing low and close'),
    dict(key='prop_flyby', file='ambience/prop_flyby_02.ogg', src='prop_distant', chan='M',
         ops=[('hp', 60), ('cut', 0.5, 15.5), ('fade', 0.5, 2.5)], kind='oneshot', tgt=-19, kbps=64,
         what='prop plane passing high, distant'),
    dict(key='jet_start', file='vehicles/jet_start_01.ogg', src='jet_startup', chan='M',
         ops=[('declip',), ('hp', 25), ('cut', 10.0, 19.5), ('fade', 0.4, 3.0)], kind='oneshot', tgt=-17,
         kbps=80, what='fighter start: spool whine, light-off, settles'),
    dict(key='jet_idle', file='vehicles/jet_idle.ogg', src='jet_startup', chan='M',
         ops=[('declip',), ('hp', 25)], kind='loop', loop=(24.0, 17.0, 24.0, 0.8), tgt=-20, kbps=80,
         what='fighter at ground idle (whine)'),
    dict(key='jet_mid', file='vehicles/jet_mid.ogg', src='jet_loop', chan='M',
         ops=[('hp', 25)], kind='loop', loop=(1.0, 20.0, 27.0, 0.8), tgt=-20, kbps=64,
         what='jet engine roar, steady'),
    dict(key='jet_high', file='vehicles/jet_high.ogg', src='jet_takeoff', chan='M',
         ops=[('hp', 25)], kind='loop', loop=(3.0, 6.4, 7.4, 0.6), tgt=-20, kbps=64,
         what='jet at full power on the runway'),
    dict(key='jet_stop', file='vehicles/jet_stop_01.ogg', src='jet_powerdown', chan='L',
         ops=[('hp', 25), ('cut', 0.0, 9.4), ('fade', 0.25, 3.0)], kind='oneshot', tgt=-17, kbps=64,
         what='jet spooling down (one channel: the sum cancels)'),
    dict(key='jet_takeoff', file='ambience/jet_takeoff_01.ogg', src='jet_takeoff', chan='M',
         ops=[('hp', 25), ('cut', 0.0, 23.2), ('fade', 0.8, 4.0)], kind='oneshot', tgt=-19, kbps=64,
         what='fighter taking off, heard from the field'),
    dict(key='jet_flyby', file='ambience/jet_flyby_01.ogg', src='jet_behind', chan='R',
         ops=[('hp', 25), ('cut', 1.4, 11.6), ('fade', 0.3, 1.2)], kind='oneshot', tgt=-19, kbps=64,
         what='fighter flying past (the louder channel; the two are uncorrelated)'),
    dict(key='jet_flyby', file='ambience/jet_flyby_02.ogg', src='jet_f106_flyby', chan='M',
         ops=[('hp', 25), ('cut', 0.0, 6.04), ('fade', 1.0, 1.4)], kind='oneshot', tgt=-19, kbps=64,
         what='fighter roar passing'),
    # boats
    dict(key='outboard_high', file='vehicles/outboard_high.ogg', src='boat_thai', chan='M',
         ops=[('hp', 30)], kind='loop', loop=(2.0, 20.0, 30.0, 0.5), tgt=-20, kbps=64,
         what='small boat motor at speed (longtail)', meta=dict(f0=33.25)),
    dict(key='outboard_low', file='vehicles/outboard_low.ogg', src='boat_river', chan='M',
         ops=[('hp', 30)], kind='loop', loop=(0.5, 13.0, 16.5, 0.6), tgt=-20, kbps=64,
         what='boat motor low and the water, from on board'),
    dict(key='boat_diesel', file='vehicles/boat_diesel.ogg', src='boat_diesel', chan='M',
         ops=[('hp', 30)], kind='loop', loop=(8.0, 9.0, 13.0, 0.5), tgt=-20, kbps=64,
         what='fishing boat diesel idling'),
    # police radio
    dict(key='police_radio', file='vehicles/police_radio_01.ogg', src='scanner', chan='M',
         ops=[('declip',), ('bp', 350, 3200), ('gate',)], kind='loop', loop=('gap', 0.0, 66.0, 0.4),
         tgt=-20, kbps=32, what='police / fire dispatch, part 1'),
    dict(key='police_radio', file='vehicles/police_radio_02.ogg', src='scanner', chan='M',
         ops=[('declip',), ('bp', 350, 3200), ('gate',)], kind='loop', loop=('gap', 64.0, 143.0, 0.4),
         tgt=-20, kbps=32, what='police / fire dispatch, part 2'),
    dict(key='police_radio', file='vehicles/police_radio_03.ogg', src='scanner', chan='M',
         ops=[('declip',), ('bp', 350, 3200), ('gate',)], kind='loop', loop=('gap', 141.0, 248.0, 0.4),
         tgt=-20, kbps=32, what='police / fire dispatch, part 3'),
    dict(key='radio_click', file='vehicles/radio_click_01.ogg', src='radio_click', chan='M',
         ops=[('hp', 200), ('cut', 0.07, 0.375), ('fade', 0.002, 0.04)], kind='oneshot', tgt=-18,
         kbps=64, what='radio key-up click and squelch'),
    # prison
    dict(key='prison_buzzer', file='ambience/prison_buzzer_01.ogg', src='buzzer', chan='M',
         ops=[('hp', 80), ('cut', 1.03, 3.13), ('fade', 0.003, 0.4)], kind='oneshot', tgt=-18, kbps=64,
         what='door buzzer, short'),
    dict(key='prison_buzzer_long', file='ambience/prison_buzzer_02.ogg', src='buzzer', chan='M',
         ops=[('hp', 80), ('cut', 1.03, 3.13), ('sustain', 0.1, 0.42, 3.4), ('fade', 0.003, 0.5)],
         kind='oneshot', tgt=-18, kbps=64, what='door buzzer held about 2 s'),
    dict(key='lock_turn', file='ambience/lock_turn_01.ogg', src='locking_door', chan='R',
         ops=[('declip',), ('hp', 60), ('cut', 0.0, 0.84), ('fade', 0.003, 0.06)], kind='oneshot',
         tgt=-19, kbps=64, what='key turning a heavy lock (the louder channel)'),
    dict(key='cell_door_unlatch', file='ambience/cell_door_unlatch_01.ogg', src='metal_door', chan='M',
         ops=[('hp', 50), ('cut', 0.62, 1.72), ('fade', 0.01, 0.05)], kind='oneshot', tgt=-19, kbps=64,
         what='steel door handle, latch and rattle'),
    dict(key='cell_door_slam', file='ambience/cell_door_slam_01.ogg', src='metal_door', chan='M',
         ops=[('hp', 40), ('cut', 1.70, 6.3), ('fade', 0.004, 1.2)], kind='oneshot', tgt=-15, kbps=80,
         what='steel door slammed shut, long tail'),
] + [
    dict(key='keys_jingle', file=f'ambience/keys_jingle_{i + 1:02d}.ogg', src='keys', chan='M',
         ops=[('hp', 120), ('cut', a - 0.05, b + 0.25), ('fade', 0.01, 0.2)], kind='oneshot', tgt=-22,
         kbps=64, what='a ring of keys jingling (walking)')
    for i, (a, b) in enumerate([(3.3, 6.3), (6.95, 11.15), (17.0, 18.25), (28.7, 31.15)])
] + [
    dict(key='keys_shake', file=f'ambience/keys_shake_{i + 1:02d}.ogg', src='keys', chan='M',
         ops=[('hp', 120), ('cut', a - 0.05, b + 0.25), ('fade', 0.01, 0.15)], kind='oneshot', tgt=-22,
         kbps=64, what='keys taken out / a short shake')
    for i, (a, b) in enumerate([(0.35, 1.0), (11.65, 12.15), (14.25, 14.9), (20.4, 21.1),
                                (23.0, 23.5), (25.55, 26.5)])
] + [
    # swamp
    dict(key='bed_swamp_night', file='ambience/bed_swamp_night_01.ogg', src='swamp_night', chan='M',
         ops=[('hp', 90)], kind='loop', loop=(0.6, 27.0, 33.0, 1.5), stereo='pseudo', tgt=-23, kbps=96,
         what='swamp at night: crickets, cicadas'),
    dict(key='bed_swamp_frogs', file='ambience/bed_swamp_frogs_01.ogg', src='frogs', chan='S',
         ops=[('hp', 90)], kind='loop', loop=(1.6, 16.0, 20.0, 0.8), quiet=True, tgt=-23, kbps=96,
         what='frogs croaking at night'),
]


def diesel_segments(x):
    """Onsets of the 8 takes in the diesel file (each starts after a silent gap)."""
    e = env_db(x, 0.02)
    on = []
    quiet = 0
    for i, v in enumerate(e):
        if v < -60:
            quiet += 1
        else:
            if quiet >= 3 or (i == 0 and v > -60):
                on.append(i * 0.02)
            quiet = 0
    return on


def gate(x):
    """Downward expander for the scanner: between transmissions the radio squelch closes (-18 dB), with a
    10 ms open and a 250 ms close so word tails survive."""
    e = env_db(x, 0.01)
    on = (e > np.percentile(e, 30) + 9).astype(float)
    # hold open 300 ms after speech
    hold = int(0.3 / 0.01)
    k = np.convolve(on, np.ones(hold), mode='full')[: len(on)] > 0
    g = np.where(k, 1.0, 10 ** (-18 / 20))
    sm = np.zeros_like(g)
    cur = g[0]
    for i, v in enumerate(g):
        cur = v if v > cur else cur + (v - cur) * 0.04
        sm[i] = cur
    gs = np.repeat(sm, int(0.01 * SR))
    gs = np.pad(gs, (0, max(0, len(x) - len(gs))), constant_values=gs[-1])[: len(x)]
    return x * gs


def gap_loop(x, s0, s1):
    """For the scanner: start and end in the middle of the longest gaps near s0 and s1."""
    e = env_db(x, 0.05)

    def mid_gap(t):
        i0, i1 = int(max(0, t - 6) / 0.05), int(min(len(x) / SR, t + 6) / 0.05)
        q = e[i0:i1] < np.percentile(e, 30) + 4
        best, run, start = (0, 0), 0, 0
        for i, v in enumerate(q):
            run = run + 1 if v else 0
            if run == 1:
                start = i
            if run > best[0]:
                best = (run, start)
        return (i0 + best[1] + best[0] / 2) * 0.05

    return mid_gap(s0), mid_gap(s1)


def run_spec(s, src_dir, out_root):
    x = decode(os.path.join(src_dir, s['src'] + '.mp3'))
    y = pick_channels(x, s['chan'])
    notes = []
    for op in s['ops']:
        k = op[0]
        if k == 'declip':
            y, n = declip(y)
            if n:
                notes.append(f'declipped {n} samples')
        elif k == 'hp':
            y = filt(y, 'high', op[1])
            notes.append(f'high-pass {op[1]} Hz')
        elif k == 'lp':
            y = filt(y, 'low', op[1], op[2] if len(op) > 2 else 2)
            notes.append(f'low-pass {op[1]} Hz')
        elif k == 'bp':
            y = filt(filt(y, 'high', op[1], 4), 'low', op[2], 4)
            notes.append(f'band-pass {op[1]}-{op[2]} Hz')
        elif k == 'gate':
            y = gate(y)
            notes.append('squelch gate -18 dB between transmissions')
        elif k == 'cut':
            y = cut(y, op[1], op[2])
            notes.append(f'cut {op[1]:.2f}-{op[2]:.2f} s')
        elif k == 'seg':
            on = diesel_segments(y)
            a = on[op[1]]
            y = cut(y, max(0, a - 0.03), a - 0.03 + op[2])
            notes.append(f'take {op[1] + 1} at {a:.2f} s, {op[2]} s')
        elif k == 'sustain':
            y = extend_sustain(y, op[1], op[2], op[3])
            notes.append(f'sustain {op[1]}-{op[2]} s extended to {op[3]} s')
        elif k == 'fade':
            y = fade(y, op[1], op[2])
            notes.append(f'fades {op[1] * 1000:.0f} ms / {op[2] * 1000:.0f} ms')
    loop_info = None
    if s['kind'] == 'loop':
        lp = s['loop']
        if lp[0] == 'gap':
            a, b = gap_loop(y, lp[1], lp[2])
            n = int((b - a) * SR)
            info = (None, n, None, 0, 0)
            xf = lp[3]
        else:
            a_given, lmin, lmax, xf0 = lp
            dur = len(y) / SR
            # a few start points; keep the one whose rendered seam is smoothest (level step across the wrap
            # plus the level difference of the half seconds either side)
            best = None
            for da in (0.0, 1.3, 2.7, 4.1, 6.0):
                a = a_given + da
                if a + lmin + xf0 + 0.5 > dur:
                    continue
                if s.get('quiet'):
                    a = quiet_start(y, a)
                info = find_loop(y, a, lmin, lmax, quiet=bool(s.get('quiet')))
                if info is None:
                    continue
                try:
                    trial = make_loop(y, a, info[1], xf0)
                except ValueError:
                    continue
                sc = seam_check(trial[0])
                cost = sc['seamStepDb'] + 0.5 * abs(sc['halfSecondLevelsDb'][0] - sc['halfSecondLevelsDb'][1])
                if best is None or cost < best[0]:
                    best = (cost, a, info, trial)
            _, a, info, trial = best
            n = info[1]
        body, corr, shape, xf = trial if lp[0] != 'gap' else make_loop(y, a, n, xf)
        if s.get('stereo') == 'pseudo':
            body = pseudo_stereo(body)
        y = body
        sc = seam_check(y)
        loop_info = dict(start=round(a, 3), length=round(n / SR, 3), xfade=xf, xfCorr=round(corr, 2),
                         shape=shape, matchScore=None if info[0] is None else round(float(info[0]), 3),
                         waveCorr=None if info[2] is None else round(float(info[2]), 3),
                         levelJumpDb=round(float(info[3]), 2), tiltJumpDb=round(float(info[4]), 2),
                         seam=sc)
        notes.append(f'loop {a:.2f} s + {n / SR:.2f} s, {shape} cross-fade {xf} s')
    # level: bake the category target in, but never above -1 dBTP in the file (the rest goes to index norm)
    y = y - (np.mean(y, axis=0) if s['kind'] == 'loop' else 0)
    lv = lufs_integrated(y) if s['kind'] == 'loop' else momentary_max(y)
    g = 10 ** ((s['tgt'] - lv) / 20)
    tp = true_peak(y * g)
    if tp > -1.0:
        g *= 10 ** ((-1.0 - tp) / 20)
    y = y * g
    out = os.path.join(out_root, s['file'])
    stereo = y.ndim == 2
    encode(y, out, s['kbps'] * (1 if not stereo else 1))
    # measure the encoded file (what the game decodes)
    z = decode(out)
    z = z.mean(axis=1) if not stereo else z
    lv2 = lufs_integrated(z) if s['kind'] == 'loop' else momentary_max(z)
    norm = 10 ** ((s['tgt'] - lv2) / 20)
    pk = float(np.abs(z).max())
    norm = min(norm, 10 ** (3.0 / 20) / pk)  # the bank's +3 dBFS peak guard
    rec = dict(key=s['key'], file=s['file'], src=s['src'], what=s['what'], kind=s['kind'],
               chan=s['chan'], stereo=stereo, dur=round(len(z) / SR, 3), target=s['tgt'],
               measure='integrated' if s['kind'] == 'loop' else 'max-100ms', lufs=round(lv2, 1),
               truePeak=round(true_peak(z), 2), norm=round(float(norm), 3), kbps=s['kbps'],
               bytes=os.path.getsize(out), notes=notes, loop=loop_info, meta=s.get('meta'))
    if loop_info:
        # the seam again, on the decoded file
        rec['loop']['seamDecoded'] = seam_check(z)
    return rec


def main():
    src_dir, out_root, rec_path = sys.argv[1:4]
    only = set(sys.argv[4:])
    recs = json.load(open(rec_path)) if os.path.exists(rec_path) and only else []
    recs = [r for r in recs if r['file'] not in {s['file'] for s in SPECS if s['key'] in only or s['file'] in only}]
    for s in SPECS:
        if only and s['key'] not in only and s['file'] not in only:
            continue
        r = run_spec(s, src_dir, out_root)
        recs.append(r)
        lp = r['loop']
        extra = ''
        if lp:
            sd = lp['seamDecoded']
            extra = (f" loop {lp['start']}+{lp['length']}s {lp['shape']} corr {lp['xfCorr']} "
                     f"seam {sd['seamStepDb']} dB (p95 {sd['stepP95Db']}) ok={sd['ok']}")
        print(f"{r['file']:42s} {r['dur']:6.2f}s {r['measure']:10s} {r['lufs']:6.1f} TP {r['truePeak']:6.2f} "
              f"norm {r['norm']:.3f} {r['bytes'] // 1024:4d} KB{extra}")
    json.dump(recs, open(rec_path, 'w'), indent=1)


if __name__ == '__main__':
    main()
