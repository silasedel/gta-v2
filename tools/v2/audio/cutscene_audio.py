#!/usr/bin/env python3
"""Plots and numbers for tools/v2/audio/cutscene_audio.mjs (cutscene loading sounds, Nov 21).

For every case recorded before and after: one PNG with two panels (before on top, after below), each with
  - the output level of the main mix (RMS and peak, dBFS, 20 ms windows) and of the other AudioContexts,
  - the loading window shaded (mission start -> the first cutscene shot fading in),
  - an event timeline: sources started (and those scheduled in the past, red), media play / pause, gain automation
    per 100 ms, long frames, freeze-watchdog chops,
and summary.json with the numbers for the loading window of each case.
  python3 tools/v2/audio/cutscene_audio.py   (reads/writes docs/v2/shots/audio_nov21/)
"""
import gzip
import json
import math
import os
import re
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = 'docs/v2/shots/audio_nov21'
RUNS = ['before', 'after']
W, PH = 1600, 430  # image width, panel height
L, R = 170, 20  # plot margins
WATCHDOG = re.compile(r'core/audio\.js:(3[5-9]\d|4[0-3]\d)$|audio/audioGate\.js')

try:
    FONT = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 13)
    FONT_B = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', 15)
except OSError:
    FONT = FONT_B = ImageFont.load_default()

C = {
    'bg': (250, 250, 248), 'grid': (225, 225, 222), 'text': (40, 40, 40), 'load': (255, 236, 200),
    'play': (220, 240, 225), 'rms': (40, 90, 170), 'peak': (150, 180, 225), 'other': (200, 120, 40),
    'src': (60, 60, 60), 'past': (210, 30, 30), 'media': (120, 60, 160), 'param': (90, 150, 90),
    'frame': (200, 80, 80), 'stall': (230, 0, 0),
}


def db(x):
    return 20 * np.log10(np.maximum(x, 1e-5))


def tap_series(rec, tap):
    """block stats -> (t seconds since begin, rms, peak, dmax) on the performance clock"""
    st = np.array(tap['st'], dtype=np.float64).reshape(-1, 4)
    if not len(st):
        return None
    clk = next((c for c in rec['clock'] if c['c'] == tap['c']), None)
    ct0, pt0 = (clk['ct'], clk['pt']) if clk else (st[0, 0], 0)
    t = (pt0 + (st[:, 0] - ct0) * 1000) / 1000
    return t, st[:, 1], st[:, 2], st[:, 3]


def windows(t, rms, peak, win=0.02):
    """20 ms windows: RMS power mean and peak max"""
    if t is None or not len(t):
        return np.array([]), np.array([]), np.array([])
    idx = np.floor((t - t[0]) / win).astype(int)
    n = idx.max() + 1
    p = np.zeros(n)
    c = np.zeros(n)
    pk = np.zeros(n)
    np.add.at(p, idx, rms ** 2)
    np.add.at(c, idx, 1)
    np.maximum.at(pk, idx, peak)
    tw = t[0] + (np.arange(n) + 0.5) * win
    return tw, np.sqrt(p / np.maximum(c, 1)), pk


def marks(rec):
    m = {k: t / 1000 for t, k in rec['marks']}
    return m.get('startMission'), m.get('scenePlaying')


def loading_span(rec):
    t0, t1 = marks(rec)
    fr = rec['frames']
    if t1 is None and t0 is not None:
        # a mission that opens on play, not on a cutscene: its black lifts when the runner is done starting
        live = [f[0] / 1000 for f in fr if f[0] / 1000 > t0 + 0.5 and f[8] == 2]
        t1 = live[0] if live else (fr[-1][0] / 1000 if fr else None)
    return t0, t1


def stats(rec):
    t0, t1 = loading_span(rec)
    out = {'loadingS': round((t1 - t0), 2) if t0 is not None and t1 else None}
    main = next((tp for tp in rec['taps'] if tp.get('main')), None)
    if main and t0 is not None:
        t, rms, peak, dmax = tap_series(rec, main)
        # from the end of the fade to black (0.6 s) to the fade-in
        sel = (t >= t0 + 0.6) & (t <= t1)
        if sel.any():
            tw, rw, pw = windows(t[sel], rms[sel], peak[sel])
            lv = db(rw)
            out['rmsDb'] = round(float(db(np.sqrt(np.mean(rms[sel] ** 2)))), 1)
            out['peakDb'] = round(float(db(peak[sel].max())), 1)
            # pumping: 20 ms windows whose level jumps by more than 12 dB from the previous one (while audible)
            jumps = np.abs(np.diff(lv)) > 12
            aud = np.maximum(lv[1:], lv[:-1]) > -60
            out['jumps12dB'] = int(np.sum(jumps & aud))
            # clicks: a sample step far above the block's own level
            ck = (dmax[sel] > 0.12) & (dmax[sel] > 6 * np.maximum(rms[sel], 1e-4))
            out['clicks'] = int(ck.sum())
        # the 2 s after the fade-in: the world coming back
        sel2 = (t >= t1) & (t <= t1 + 2)
        if sel2.any():
            out['afterFadeInRmsDb'] = round(float(db(np.sqrt(np.mean(rms[sel2] ** 2)))), 1)
    if t0 is not None:
        ev = [e for e in rec['ev'] if t0 * 1000 <= e['t'] <= t1 * 1000]
        world = [e for e in ev if not WATCHDOG.search(e.get('site', ''))]
        out['sourceStarts'] = sum(1 for e in world if e['k'] == 'src.start')
        out['pastScheduled'] = sum(1 for e in world if e['k'].startswith('src.') and e.get('past', 0) > 0)
        out['pastMaxMs'] = round(max([e.get('past', 0) for e in world] + [0]) * 1000, 1)
        out['mediaPlay'] = sum(1 for e in world if e['k'] == 'media.play')
        out['gainChanges'] = sum(1 for e in world if e['k'].startswith('param.'))
        fr = [f for f in rec['frames'] if t0 * 1000 <= f[0] <= t1 * 1000]
        if fr:
            out['framesOver200ms'] = sum(1 for f in fr if f[1] > 200)
            out['worstFrameMs'] = round(max(f[1] for f in fr))
            fz = [f[3] for f in fr if f[3] >= 0]
            gz = [f[4] for f in fr if f[4] >= 0]
            out['freezeChops'] = (fz[-1] - fz[0]) if fz else None
            out['gateChops'] = (gz[-1] - gz[0]) if gz else None
            cues = sorted({f[5] for f in fr if f[5]})
            out['scoreCues'] = cues
        # sites of the sources started on the black
        sites = {}
        for e in world:
            if e['k'] == 'src.start':
                sites[e['site']] = sites.get(e['site'], 0) + 1
        out['startSites'] = dict(sorted(sites.items(), key=lambda kv: -kv[1])[:8])
    return out


def panel(img, y0, rec, title, tmax):
    d = ImageDraw.Draw(img)
    x = lambda t: L + (W - L - R) * (t / tmax)
    lv_top, lv_h = y0 + 30, 220
    lv_y = lambda v: lv_top + lv_h * (min(0, max(-80, v)) / -80)
    d.text((L, y0 + 6), title, fill=C['text'], font=FONT_B)
    t0, t1 = loading_span(rec)
    if t0 is not None and t1:
        d.rectangle([x(t0), lv_top, x(t1), lv_top + lv_h], fill=C['load'])
        d.rectangle([x(t1), lv_top, x(tmax), lv_top + lv_h], fill=C['play'])
        d.text((x(t0) + 4, lv_top + 2), 'loading under black', fill=(150, 100, 20), font=FONT)
        d.text((x(t1) + 4, lv_top + 2), 'picture fades in', fill=(40, 120, 60), font=FONT)
    for v in range(0, -81, -20):
        d.line([L, lv_y(v), W - R, lv_y(v)], fill=C['grid'])
        d.text((L - 50, lv_y(v) - 7), f'{v} dB', fill=C['text'], font=FONT)
    for s in range(0, int(tmax) + 1, 2):
        d.line([x(s), lv_top + lv_h, x(s), lv_top + lv_h + 4], fill=C['text'])
        d.text((x(s) - 6, y0 + PH - 22), f'{s}s', fill=C['text'], font=FONT)
    for tap in sorted(rec['taps'], key=lambda tp: tp.get('main', False)):
        ser = tap_series(rec, tap)
        if ser is None:
            continue
        tw, rw, pw = windows(ser[0], ser[1], ser[2])
        if not len(tw):
            continue
        if tap.get('main'):
            d.line([(x(a), lv_y(b)) for a, b in zip(tw, db(pw)) if a <= tmax], fill=C['peak'], width=1)
            d.line([(x(a), lv_y(b)) for a, b in zip(tw, db(rw)) if a <= tmax], fill=C['rms'], width=2)
        elif np.max(rw) > 1e-4:
            d.line([(x(a), lv_y(b)) for a, b in zip(tw, db(rw)) if a <= tmax], fill=C['other'], width=1)
    # legend
    lx = W - R - 540
    d.rectangle([lx - 6, lv_top + 2, W - R - 2, lv_top + 22], fill=C['bg'])
    for i, (k, name) in enumerate([('rms', 'main mix RMS'), ('peak', 'main mix peak'), ('other', 'other contexts RMS')]):
        d.line([lx + i * 175, lv_top + 12, lx + i * 175 + 22, lv_top + 12], fill=C[k], width=3)
        d.text((lx + i * 175 + 28, lv_top + 5), name, fill=C['text'], font=FONT)
    # event rows
    rows = ['source start', 'past-scheduled', 'media play/pause', 'gain changes /100ms', 'frame > 100 ms', 'watchdog chop']
    ry = lambda i: lv_top + lv_h + 12 + i * 22
    for i, r in enumerate(rows):
        d.text((8, ry(i) + 2), r, fill=C['text'], font=FONT)
    pbin = {}
    for e in rec['ev']:
        t = e['t'] / 1000
        if t > tmax or WATCHDOG.search(e.get('site', '')):
            continue
        k = e['k']
        if k == 'src.start':
            d.line([x(t), ry(0) + 2, x(t), ry(0) + 16], fill=C['src'])
        if k.startswith('src.') and e.get('past', 0) > 0:
            d.line([x(t), ry(1) + 2, x(t), ry(1) + 16], fill=C['past'], width=2)
        if k.startswith('media.'):
            d.ellipse([x(t) - 3, ry(2) + 5, x(t) + 3, ry(2) + 11], fill=C['media'])
        if k.startswith('param.'):
            b = int(t * 10)
            pbin[b] = pbin.get(b, 0) + 1
    for b, n in pbin.items():
        h = min(16, 2 + 3 * math.log2(1 + n))
        d.rectangle([x(b / 10), ry(3) + 18 - h, x((b + 1) / 10), ry(3) + 18], fill=C['param'])
    prev = None
    for f in rec['frames']:
        t = f[0] / 1000
        if t > tmax:
            break
        if f[1] > 100:
            d.rectangle([x(t - f[1] / 1000), ry(4) + 3, x(t), ry(4) + 15], fill=C['frame'])
        chops = (f[3] if f[3] >= 0 else 0) + (f[4] if f[4] >= 0 else 0)
        if prev is not None and chops > prev:
            d.polygon([(x(t), ry(5) + 3), (x(t) - 5, ry(5) + 16), (x(t) + 5, ry(5) + 16)], fill=C['stall'])
        prev = chops


def main():
    cases = sorted({f.split('.json')[0] for r in RUNS for f in os.listdir(os.path.join(ROOT, r)) if '.json' in f}) \
        if all(os.path.isdir(os.path.join(ROOT, r)) for r in RUNS) else []
    summary = {}
    for case in cases:
        recs = {}
        for r in RUNS:
            p = os.path.join(ROOT, r, case + '.json')
            if os.path.exists(p):
                recs[r] = json.load(open(p))
            elif os.path.exists(p + '.gz'):  # the recordings are kept gzipped in the repo
                recs[r] = json.load(gzip.open(p + '.gz'))
        if not recs:
            continue
        tmax = max((rec['frames'][-1][0] / 1000 if rec['frames'] else 10) for rec in recs.values())
        img = Image.new('RGB', (W, PH * len(recs)), C['bg'])
        for i, (r, rec) in enumerate(recs.items()):
            s = stats(rec)
            summary.setdefault(case, {})[r] = s
            title = (f'{case}  [{r}]   loading {s.get("loadingS")} s   level on black {s.get("rmsDb")} dB RMS, '
                     f'peak {s.get("peakDb")} dB   level jumps >12 dB: {s.get("jumps12dB")}   '
                     f'watchdog chops: {(s.get("freezeChops") or 0) + (s.get("gateChops") or 0)}   '
                     f'sources started: {s.get("sourceStarts")}   past-scheduled: {s.get("pastScheduled")}')
            panel(img, i * PH, rec, title, tmax)
        img.save(os.path.join(ROOT, case + '.png'))
        print('->', os.path.join(ROOT, case + '.png'))
    json.dump(summary, open(os.path.join(ROOT, 'summary.json'), 'w'), indent=1)
    print(json.dumps(summary, indent=1))


if __name__ == '__main__':
    sys.exit(main())
