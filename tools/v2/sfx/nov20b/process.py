"""Nov 20 (night) batch: the user's 20 gore / impact / metal / ambience downloads -> game assets.

Same pipeline as tools/v2/sfx/nov20/process.py (imported: decode, declip, filters, fades, autocorrelation loops with a
continuation cross-fade, seam check, loudness, Opus encode, re-measure of the encoded file), plus:
  ('rate', r)                     resample by r (r > 1: higher and shorter), for pitched variants of one hit
  ('layer', src, a, b, gain_db, lp_hz | 0, rate)   mix a cut of another source under the current one
  ('enhance', lo, hi, drive, mix_db)   harmonics of the lo..hi band (soft saturation, band-passed 2x lo .. 6x hi) so
                                  a sub drone is heard on small speakers
Usage: process.py SRC_DIR OUT_ROOT RECORDS.json [only-file-or-key ...]
SRC_DIR holds the sources copied under short names (see SOURCES below)."""
import json
import os
import sys
from fractions import Fraction

import numpy as np
from scipy.signal import resample_poly

import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location(
    'sfx_nov20_process', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'nov20', 'process.py'))
P = importlib.util.module_from_spec(_spec)  # the Nov 20 pipeline
_spec.loader.exec_module(P)

SR = P.SR

# short name -> the user's file in Models/_Inbox/audio/nov20_user2/
SOURCES = {
    'body_rip': 'Body Rip Aapart.mp3',
    'bone_crunch': 'Bone Crunch.mp3',
    'blood_squish': 'Brutal Blood Squish.mp3',
    'squirt_scream': 'Brutal Bloody Squirt with male scream.mp3',
    'brutal_lethal': 'Brutal Lethal Hit.mp3',
    'hard_impact': 'HARD Impact.mp3',
    'hard_whoosh': 'HARD impact (whoosh before).mp3',
    'instant_kill': 'Hard Instant Kill.mp3',
    'hard_punch': 'Hard Punch.mp3',
    'huge_explosion': 'Huge Explosion.mp3',
    'huge_gunshot': 'Huge Gunshot.mp3',
    'lake_waves': 'Lake waves.mp3',
    'metal_hit': 'Large Metal Hit.mp3',
    'lethal_impact': 'Lethal Impact.mp3',
    'metal_steps': 'Metal steps.mp3',
    'industrial': 'Ominus Indrustrial Ambience.mp3',
    'weak_gunshot': 'Weak Gunshot.mp3',
    'body_fall_a': 'body fall.mp3',
    'body_fall_b': 'body-fall.mp3',
    'weak_punch': 'weak punch.mp3',
}

# onsets of the steps in 'Metal steps' (onsets.py; the rattles at 3.0-3.9 s are left out)
STEPS = [0.95, 1.81, 2.67, 4.28, 5.07, 5.77, 6.62, 7.41, 8.18, 8.96, 9.75, 10.52, 11.28, 12.05]


def one(key, file, src, ops, tgt, what, chan='M', kbps=96, kind='oneshot', **kw):
    return dict(key=key, file=file, src=src, chan=chan, ops=ops, kind=kind, tgt=tgt, kbps=kbps, what=what, **kw)


SPECS = [
    # ---------------- bones (combat, impacts -16) ----------------
    one('bone_snap', 'combat/bone_snap_01.ogg', 'bone_crunch',
        [('declip',), ('hp', 120), ('cut', 0.36, 0.62), ('fade', 0.002, 0.12)], -16,
        'limb snap: the double crack'),
    one('bone_snap', 'combat/bone_snap_02.ogg', 'bone_crunch',
        [('declip',), ('hp', 120), ('cut', 0.365, 0.428), ('fade', 0.002, 0.025)], -16,
        'limb snap: the first crack alone, very short'),
    one('bone_snap', 'combat/bone_snap_03.ogg', 'bone_crunch',
        [('declip',), ('hp', 120), ('cut', 0.42, 0.62), ('fade', 0.002, 0.1)], -16,
        'limb snap: the second crack and its splinter'),
    one('bone_snap', 'combat/bone_snap_04.ogg', 'bone_crunch',
        [('declip',), ('hp', 120), ('cut', 0.36, 0.62), ('rate', 1.16), ('fade', 0.002, 0.1)], -16,
        'limb snap, higher (a thinner bone)'),
    one('bone_snap', 'combat/bone_snap_05.ogg', 'bone_crunch',
        [('declip',), ('hp', 100), ('cut', 0.42, 0.62), ('rate', 0.86), ('fade', 0.002, 0.1)], -16,
        'limb snap, lower (a thicker bone)'),
    one('bone_snap', 'combat/bone_snap_06.ogg', 'bone_crunch',
        [('declip',), ('hp', 100), ('cut', 0.365, 0.44), ('rate', 0.93), ('fade', 0.002, 0.03)], -16,
        'limb snap, short and a little lower'),
    one('bone_crack', 'combat/bone_crack_01.ogg', 'bone_crunch',
        [('declip',), ('hp', 60), ('cut', 0.345, 0.86), ('fade', 0.006, 0.2)], -16,
        'spine / ribs: a short grind, the double crack, the crunch settling'),
    one('bone_crack', 'combat/bone_crack_02.ogg', 'bone_crunch',
        [('declip',), ('hp', 60), ('cut', 0.35, 0.86), ('rate', 0.85),
         ('layer', 'blood_squish', 0.05, 0.4, -9, 2500, 0.9), ('fade', 0.005, 0.2)], -16,
        'spine / ribs, lower, with a wet crush under it'),
    one('bone_crack', 'combat/bone_crack_03.ogg', 'brutal_lethal',
        [('hp', 80), ('cut', 0.33, 0.95), ('fade', 0.004, 0.25)], -16,
        'ribs caving: a run of crunches'),
    one('bone_crack', 'combat/bone_crack_04.ogg', 'brutal_lethal',
        [('hp', 80), ('cut', 2.27, 2.95), ('layer', 'bone_crunch', 0.36, 0.62, -4, 0, 0.9),
         ('fade', 0.004, 0.25)], -16, 'spine: a crack into a crunching run'),
    # ---------------- fatal hit layers ----------------
    one('hit_fatal', 'combat/hit_fatal_01.ogg', 'lethal_impact',
        [('hp', 30), ('cut', 0.235, 1.097), ('fade', 0.002, 0.3)], -16, 'lethal blow: a hard crack with body'),
    one('hit_fatal', 'combat/hit_fatal_02.ogg', 'instant_kill',
        [('hp', 30), ('cut', 0.235, 1.25), ('fade', 0.002, 0.35)], -16, 'lethal blow: heavy and deep'),
    one('hit_fatal', 'combat/hit_fatal_03.ogg', 'brutal_lethal',
        [('hp', 30), ('cut', 0.04, 1.0), ('fade', 0.003, 0.25)], -16, 'lethal blow with a crunch after it'),
    one('hit_fatal', 'combat/hit_fatal_04.ogg', 'brutal_lethal',
        [('hp', 30), ('cut', 1.33, 1.95), ('fade', 0.003, 0.2)], -16, 'lethal blow, shorter'),
    one('hit_fatal', 'combat/hit_fatal_05.ogg', 'brutal_lethal',
        [('hp', 30), ('cut', 1.96, 2.95), ('fade', 0.003, 0.3)], -16, 'lethal blow, the biggest of the three'),
    # ---------------- car into a body ----------------
    one('body_car_hit', 'combat/body_car_hit_01.ogg', 'hard_impact',
        [('hp', 30), ('cut', 0.27, 1.6), ('fade', 0.002, 0.4)], -16, 'body hit by a car: crack and boom'),
    one('body_car_hit', 'combat/body_car_hit_02.ogg', 'hard_punch',
        [('hp', 30), ('cut', 0.055, 0.8), ('layer', 'metal_hit', 0.17, 0.6, -13, 3500, 1.0),
         ('fade', 0.002, 0.25)], -16, 'body thump with the panel denting under it'),
    one('body_car_hit', 'combat/body_car_hit_03.ogg', 'hard_whoosh',
        [('hp', 30), ('cut', 0.295, 1.3), ('fade', 0.002, 0.35)], -16, 'body hit by a car: double thud'),
    one('body_car_hit', 'combat/body_car_hit_04.ogg', 'hard_punch',
        [('hp', 30), ('cut', 0.055, 0.8), ('rate', 0.88), ('layer', 'metal_hit', 1.43, 1.9, -12, 3000, 1.0),
         ('fade', 0.002, 0.25)], -16, 'deeper body thump and a panel'),
    # ---------------- blood ----------------
    one('blood_spatter', 'combat/blood_spatter_01.ogg', 'blood_squish',
        [('hp', 150), ('cut', 0.67, 1.06), ('fade', 0.004, 0.12)], -20, 'wet splat, drips'),
    one('blood_spatter', 'combat/blood_spatter_02.ogg', 'blood_squish',
        [('hp', 150), ('cut', 1.08, 1.52), ('fade', 0.004, 0.12)], -20, 'wet splat, small'),
    one('blood_spatter', 'combat/blood_spatter_03.ogg', 'body_rip',
        [('hp', 150), ('cut', 0.64, 1.2), ('fade', 0.004, 0.15)], -20, 'spatter on the ground'),
    one('blood_spatter', 'combat/blood_spatter_04.ogg', 'body_rip',
        [('hp', 150), ('cut', 1.2, 1.92), ('fade', 0.004, 0.2)], -20, 'spatter, a few drops'),
    one('blood_spatter', 'combat/blood_spatter_05.ogg', 'squirt_scream',
        [('hp', 150), ('cut', 1.17, 1.62), ('fade', 0.004, 0.12)], -20, 'squirt landing (after the scream)'),
    one('gore_squish', 'combat/gore_squish_01.ogg', 'blood_squish',
        [('hp', 60), ('cut', 0.035, 0.68), ('fade', 0.003, 0.12)], -16, 'wet crush'),
    one('gore_squish', 'combat/gore_squish_02.ogg', 'squirt_scream',
        [('hp', 60), ('cut', 0.055, 0.275), ('fade', 0.003, 0.085)], -16,
        'squirt hit, cut before the scream starts'),
    one('gore_squish', 'combat/gore_squish_03.ogg', 'blood_squish',
        [('hp', 60), ('cut', 0.035, 0.6), ('rate', 0.88), ('fade', 0.003, 0.12)], -16, 'wet crush, lower'),
    one('gore_rip', 'combat/gore_rip_01.ogg', 'body_rip',
        [('hp', 60), ('cut', 0.035, 1.0), ('fade', 0.003, 0.25)], -16, 'tearing flesh, then drips'),
    one('gore_rip', 'combat/gore_rip_02.ogg', 'body_rip',
        [('hp', 60), ('cut', 0.035, 0.75), ('rate', 0.9), ('layer', 'blood_squish', 0.05, 0.5, -8, 0, 1.0),
         ('fade', 0.003, 0.2)], -16, 'tear with a crush under it'),
    one('gore_scream', 'combat/gore_scream_01.ogg', 'squirt_scream',
        [('hp', 80), ('cut', 0.05, 1.62), ('fade', 0.003, 0.15)], -14,
        'blood squirt and a man screaming (rare: a survivor with a bad break)'),
    # ---------------- punches, grapple ----------------
    one('punch_heavy', 'combat/punch_heavy_07.ogg', 'hard_punch',
        [('hp', 35), ('cut', 0.055, 0.7), ('fade', 0.002, 0.25)], -16, 'hard punch to the body'),
    one('punch_heavy', 'combat/punch_heavy_08.ogg', 'hard_punch',
        [('hp', 35), ('cut', 0.055, 0.7), ('rate', 0.9), ('fade', 0.002, 0.25)], -16, 'hard punch, deeper'),
    one('punch_hard', 'combat/punch_hard_01.ogg', 'hard_impact',
        [('hp', 30), ('cut', 0.27, 1.5), ('fade', 0.002, 0.35)], -16, 'knockout blow: crack, then the boom'),
    one('punch_hard', 'combat/punch_hard_02.ogg', 'hard_whoosh',
        [('hp', 30), ('cut', 0.295, 1.3), ('fade', 0.002, 0.35)], -16, 'heavy blow (the hit of the whoosh take)'),
    one('punch_hard', 'combat/punch_hard_03.ogg', 'hard_impact',
        [('hp', 30), ('cut', 0.27, 1.5), ('rate', 1.1), ('fade', 0.002, 0.35)], -16, 'knockout blow, tighter'),
    one('punch_hard', 'combat/punch_hard_04.ogg', 'hard_whoosh',
        [('hp', 30), ('cut', 0.295, 1.3), ('rate', 0.9), ('fade', 0.002, 0.35)], -16, 'heavy blow, deeper'),
    one('swing_heavy', 'combat/swing_heavy_01.ogg', 'hard_whoosh',
        [('hp', 80), ('cut', 0.05, 0.3), ('fade', 0.04, 0.1)], -16,
        'the whoosh before a heavy blow (ends where the hit was)'),
    one('swing_heavy', 'combat/swing_heavy_02.ogg', 'hard_whoosh',
        [('hp', 80), ('cut', 0.05, 0.3), ('rate', 1.12), ('fade', 0.04, 0.09)], -16, 'heavy whoosh, quicker'),
    one('punch_light', 'combat/punch_light_01.ogg', 'weak_punch',
        [('declip',), ('hp', 60), ('cut', 0.075, 0.339), ('fade', 0.002, 0.08)], -16, 'light hit, slap of a jab'),
    one('punch_light', 'combat/punch_light_02.ogg', 'weak_punch',
        [('declip',), ('hp', 60), ('cut', 0.075, 0.339), ('rate', 1.12), ('fade', 0.002, 0.08)], -16,
        'light hit, higher'),
    one('punch_light', 'combat/punch_light_03.ogg', 'weak_punch',
        [('declip',), ('hp', 60), ('cut', 0.075, 0.339), ('rate', 0.88), ('fade', 0.002, 0.08)], -16,
        'light hit, lower'),
    # ---------------- guns, explosions ----------------
    one('gun_suppressed', 'combat/gun_suppressed_01.ogg', 'weak_gunshot',
        [('hp', 40), ('cut', 0.06, 0.85), ('fade', 0.002, 0.3)], -10, 'suppressed shot: a hard pop, little tail'),
    one('gun_suppressed', 'combat/gun_suppressed_02.ogg', 'weak_gunshot',
        [('hp', 40), ('cut', 0.06, 0.85), ('rate', 1.1), ('fade', 0.002, 0.3)], -10, 'suppressed shot, higher'),
    one('gun_suppressed', 'combat/gun_suppressed_03.ogg', 'weak_gunshot',
        [('hp', 40), ('cut', 0.06, 0.85), ('rate', 0.92), ('fade', 0.002, 0.3)], -10, 'suppressed shot, lower'),
    one('gun_shotgun', 'combat/gun_shotgun_06.ogg', 'huge_gunshot',
        [('declip',), ('hp', 30), ('cut', 0.025, 2.0), ('fade', 0.002, 0.7)], -10,
        'shotgun: a deep boom with a long tail (the source is hard-clipped: declipped; kept after the mix check)'),
    one('explosion_big', 'combat/explosion_car_03.ogg', 'huge_explosion',
        [('declip',), ('hp', 22), ('cut', 0.44, 6.06), ('fade', 0.003, 1.6)], -10,
        'huge blast, long low rumble (cut at the blast: the 0.3 s ignition rise before it is dropped)',
        also=['explosion_car']),
    # ---------------- metal ----------------
    one('metal_impact', 'vehicles/metal_impact_01.ogg', 'metal_hit',
        [('hp', 35), ('cut', 0.15, 1.42), ('fade', 0.002, 0.12)], -15, 'a large steel part hit hard, ringing'),
    one('metal_impact', 'vehicles/metal_impact_02.ogg', 'metal_hit',
        [('hp', 35), ('cut', 1.42, 5.07), ('fade', 0.002, 1.4)], -15, 'steel hit, bouncing, long ring'),
    one('debris_metal', 'vehicles/debris_metal_01.ogg', 'metal_hit',
        [('hp', 60), ('cut', 1.86, 2.5), ('fade', 0.004, 0.2)], -19, 'a metal part landing, ringing'),
    one('debris_metal', 'vehicles/debris_metal_02.ogg', 'metal_hit',
        [('hp', 60), ('cut', 2.5, 2.78), ('fade', 0.004, 0.08)], -19, 'small metal clank'),
    one('debris_metal', 'vehicles/debris_metal_03.ogg', 'metal_hit',
        [('hp', 60), ('cut', 2.78, 3.6), ('fade', 0.004, 0.4)], -19, 'a metal part bouncing to rest'),
    # ---------------- body falls (footsteps bank, -20) ----------------
    one('bodyfall_hard', 'footsteps/bodyfall_hard_01.ogg', 'body_fall_a',
        [('hp', 35), ('cut', 0.05, 0.86), ('fade', 0.002, 0.2)], -20, 'body dropping on a hard floor, two thumps',
        also=['bodyfall_concrete', 'bodyfall_asphalt', 'bodyfall_tile', 'bodyfall_wood']),
    one('bodyfall_hard', 'footsteps/bodyfall_hard_02.ogg', 'body_fall_a',
        [('hp', 35), ('cut', 0.05, 0.86), ('rate', 0.9), ('fade', 0.002, 0.2)], -20, 'body on a hard floor, heavier',
        also=['bodyfall_concrete', 'bodyfall_asphalt', 'bodyfall_tile', 'bodyfall_wood']),
    one('bodyfall_soft', 'footsteps/bodyfall_soft_01.ogg', 'body_fall_b',
        [('hp', 30), ('cut', 0.405, 1.85), ('fade', 0.006, 0.4)], -20, 'body falling on soft ground, settling',
        also=['bodyfall_grass', 'bodyfall_sand']),
    one('bodyfall_soft', 'footsteps/bodyfall_soft_02.ogg', 'body_fall_b',
        [('hp', 30), ('cut', 0.405, 1.3), ('rate', 1.08), ('fade', 0.006, 0.3)], -20, 'body on soft ground, shorter',
        also=['bodyfall_grass', 'bodyfall_sand']),
] + [
    # ---------------- metal stairs / fire escape (footsteps, -23) ----------------
    one('step_metal_stairs', f'footsteps/step_metal_stairs_{i + 1:02d}.ogg', 'metal_steps',
        [('hp', 60), ('expand', -31, 12), ('cut', t - 0.02, t + 0.5), ('fade', 0.003, 0.22)], -23,
        'a step on a hollow steel stair / fire escape landing (rings)', kbps=64)
    for i, t in enumerate(STEPS)
] + [
    # ---------------- ambience ----------------
    one('bed_industrial', 'ambience/bed_industrial_01.ogg', 'industrial',
        [('declip',), ('hp', 28, 4), ('enhance', 35, 140, 4.0, -12)], -23,
        'ominous industrial drone (tunnels, the prison block, industrial districts)', chan='S', kbps=96,
        kind='loop', loop=(121.0, 30.0, 46.0, 1.5)),
    one('water_lap', 'ambience/water_lap_01.ogg', 'lake_waves',
        [('hp', 70)], -20, 'water lapping against pilings / a hull (positional loop)', kbps=64,
        kind='loop', loop=(0.4, 12.0, 19.0, 0.8)),
]


def expand(y, thr_db, rng_db):
    """Downward expander on a 5 ms envelope: under thr_db the gain falls 2 dB per dB, to -rng_db; 3 ms attack,
    120 ms release, so step tails ring out and only the room noise between them is lowered."""
    m = np.abs(y) if y.ndim == 1 else np.abs(y).mean(axis=1)
    w = int(0.005 * SR)
    e = 20 * np.log10(np.sqrt(np.convolve(m ** 2, np.ones(w) / w, 'same')) + 1e-9)
    gdb = np.clip((e - thr_db) * 2.0, -rng_db, 0)
    a, r = 1 - np.exp(-1 / (0.003 * SR)), 1 - np.exp(-1 / (0.12 * SR))
    out = np.empty_like(gdb)
    cur = gdb[0]
    for i, v in enumerate(gdb):
        cur += (v - cur) * (a if v > cur else r)
        out[i] = cur
    return (y.T * 10 ** (out / 20)).T


def rate(y, r):
    fr = Fraction(1 / r).limit_denominator(60)
    return resample_poly(y, fr.numerator, fr.denominator, axis=0)


def enhance(y, lo, hi, drive, mix_db):
    """Harmonics of the drone's low band: soft-saturate lo..hi, keep the 2x lo .. 6x hi products, mix them under."""
    band = P.filt(P.filt(y, 'high', lo, 4), 'low', hi, 4)
    ref = np.sqrt(np.mean(band ** 2)) + 1e-12
    sat = np.tanh(drive * band / (3 * ref))
    harm = P.filt(P.filt(sat, 'high', 2 * lo, 4), 'low', min(6 * hi, 4000), 4)
    harm *= np.sqrt(np.mean(band ** 2)) / (np.sqrt(np.mean(harm ** 2)) + 1e-12) * 10 ** (mix_db / 20)
    return y + harm


_cache = {}


def source(src_dir, name):
    if name not in _cache:
        _cache[name] = P.decode(os.path.join(src_dir, name + '.mp3'))
    return _cache[name]


def run_spec(s, src_dir, out_root):
    """P.run_spec with the extra ops: ops are applied here, then the Nov 20 loop / level / encode / re-measure runs on
    the result (passed through a temp source with no further ops)."""
    x = source(src_dir, s['src'])
    y = P.pick_channels(x, s['chan'])
    notes = []
    rest = []
    for op in s['ops']:
        k = op[0]
        if k == 'rate':
            y = rate(y, op[1])
            notes.append(f'rate x{op[1]}')
        elif k == 'layer':
            _, src, a, b, gdb, lp, r = op
            z = P.pick_channels(source(src_dir, src), 'M')
            z = P.filt(z, 'high', 40)
            if lp:
                z = P.filt(z, 'low', lp)
            z = P.cut(z, a, b)
            if r != 1:
                z = rate(z, r)
            z = P.fade(z, 0.002, min(0.08, len(z) / SR / 3))
            lvy = P.momentary_max(y)
            lvz = P.momentary_max(z)
            z = z * 10 ** ((lvy + gdb - lvz) / 20)
            if y.ndim == 2:
                z = np.stack([z, z], axis=1)
            n = max(len(y), len(z))
            pad = lambda v: np.pad(v, [(0, n - len(v))] + [(0, 0)] * (v.ndim - 1))
            y = pad(y) + pad(z)
            notes.append(f'layer {src} {a:.2f}-{b:.2f} s at {gdb} dB' + (f' (low-pass {lp} Hz)' if lp else ''))
        elif k == 'expand':
            y = expand(y, op[1], op[2])
            notes.append(f'downward expander under {op[1]} dBFS (up to -{op[2]} dB): room noise between steps')
        elif k == 'enhance':
            y = enhance(y, *op[1:])
            notes.append(f'harmonics of {op[1]}-{op[2]} Hz mixed at {op[4]} dB (heard on small speakers)')
        elif k == 'hp' and len(op) > 2:
            y = P.filt(y, 'high', op[1], op[2])
            notes.append(f'high-pass {op[1]} Hz (order {op[2]})')
        else:
            # the Nov 20 ops, applied in order on the current signal
            y, n2 = apply_p_op(y, op)
            notes += n2
    y, red = auto_limit(y, s)
    if red > 0.05:
        notes.append(f'peaks limited {red} dB (1 ms attack, 60 ms release)')
    # hand the prepared signal to the Nov 20 run (loop search, level, encode, measure)
    tmp_name = '__prep__'
    _write_prep(src_dir, tmp_name, y)
    s2 = dict(s, src=tmp_name, ops=[], chan='S' if y.ndim == 2 else 'M')
    rec = P.run_spec(s2, src_dir, out_root)
    rec['src'] = s['src']
    rec['chan'] = s['chan']
    rec['notes'] = notes + rec['notes']
    rec['also'] = s.get('also', [])
    return rec


def apply_p_op(y, op):
    k = op[0]
    if k == 'declip':
        y, n = P.declip(y)
        return y, ([f'declipped {n} samples'] if n else [])
    if k == 'hp':
        return P.filt(y, 'high', op[1]), [f'high-pass {op[1]} Hz']
    if k == 'lp':
        return P.filt(y, 'low', op[1], op[2] if len(op) > 2 else 2), [f'low-pass {op[1]} Hz']
    if k == 'cut':
        return P.cut(y, op[1], op[2]), [f'cut {op[1]:.3f}-{op[2]:.3f} s']
    if k == 'fade':
        return P.fade(y, op[1], op[2]), [f'fades {op[1] * 1000:.0f} ms / {op[2] * 1000:.0f} ms']
    raise ValueError(f'unknown op {op}')


def limit(y, ceiling, att=0.001, rel=0.06):
    """Lookahead peak limiter: gain never lets |y| pass ceiling; 1 ms attack (backward), 60 ms release (forward)."""
    a = np.abs(y) if y.ndim == 1 else np.abs(y).max(axis=1)
    g = np.minimum(1.0, ceiling / (a + 1e-12))
    ra, aa = 1 - np.exp(-1 / (rel * SR)), 1 - np.exp(-1 / (att * SR))
    out = g.copy()
    for i in range(1, len(out)):  # release
        out[i] = min(g[i], out[i - 1] + (1 - out[i - 1]) * ra)
    for i in range(len(out) - 2, -1, -1):  # attack (look ahead)
        out[i] = min(out[i], out[i + 1] + (1 - out[i + 1]) * aa)
    return (y.T * out).T


def auto_limit(y, s):
    """If the level target would push the file over -1 dBTP, limit the peaks first (at most s['limit'] dB, default 6),
    so the target is reached in the file instead of by a playback gain over 0 dBFS. A pass is kept only if it buys at
    least half its reduction back as headroom: a pure click (the weak punch, the suppressed shot) loses loudness as fast
    as peak, so limiting it would only blunt it; those keep their transient and a norm above 1 (the bank's guard)."""
    mx = s.get('limit', 6.0)
    done = 0.0

    def over_of(v):
        lv = P.lufs_integrated(v) if s['kind'] == 'loop' else P.momentary_max(v)
        g = 10 ** ((s['tgt'] - lv) / 20)
        tp = P.true_peak(v * g)
        return tp - (-1.3), g, tp

    for _ in range(3):
        over, g, tp = over_of(y)
        if over <= 0.05 or done >= mx:
            break
        red = min(over, mx - done)
        y2 = limit(y, 10 ** (tp / 20) / g * 10 ** (-red / 20) * 0.995)
        over2 = over_of(y2)[0]
        if over - over2 < 0.5 * red:
            break
        y = y2
        done += red
    return y, round(done, 1)


def _write_prep(src_dir, name, y):
    """P.run_spec decodes '<src>.mp3' with ffmpeg: write the prepared signal as 32-bit float WAV under that name
    (ffmpeg reads by content, not by extension)."""
    from scipy.io import wavfile
    wavfile.write(os.path.join(src_dir, name + '.mp3'), SR, y.astype(np.float32))


def main():
    src_dir, out_root, rec_path = sys.argv[1:4]
    only = set(sys.argv[4:])
    recs = json.load(open(rec_path)) if os.path.exists(rec_path) and only else []
    sel = [s for s in SPECS if not only or s['key'] in only or s['file'] in only]
    recs = [r for r in recs if r['file'] not in {s['file'] for s in sel}]
    for s in sel:
        r = run_spec(s, src_dir, out_root)
        recs.append(r)
        lp = r['loop']
        extra = ''
        if lp:
            sd = lp['seamDecoded']
            extra = (f" loop {lp['start']}+{lp['length']}s {lp['shape']} corr {lp['xfCorr']} "
                     f"seam {sd['seamStepDb']} dB (p95 {sd['stepP95Db']}) ok={sd['ok']}")
        print(f"{r['file']:42s} {r['dur']:6.2f}s {r['measure']:10s} {r['lufs']:6.1f} TP {r['truePeak']:6.2f} "
              f"norm {r['norm']:.3f} {r['bytes'] // 1024:4d} KB{extra}", flush=True)
    try:
        os.unlink(os.path.join(src_dir, '__prep__.mp3'))
    except OSError:
        pass
    order = {s['file']: i for i, s in enumerate(SPECS)}
    recs.sort(key=lambda r: order.get(r['file'], 999))
    json.dump(recs, open(rec_path, 'w'), indent=1)


if __name__ == '__main__':
    main()
