"""Print the source and asset tables of docs/v2/reports/sfx_nov20b.md from analysis.json and records.json.
Usage: tables.py analysis.json records.json"""
import json
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
from process import SOURCES  # noqa: E402

WHAT = {
    'body_rip': ('tearing flesh, then drips', 'good'),
    'bone_crunch': ('a creak, then a double bone crack', 'good; 23 clipped samples (+3.3 dBTP)'),
    'blood_squish': ('wet crush, drips after', 'good'),
    'squirt_scream': ('squirt, a man screaming 0.3-1.15 s, drips', 'good; the scream separates by time'),
    'brutal_lethal': ('three heavy hits, each with a crunch', 'good'),
    'hard_impact': ('a crack, then a sub boom 0.2 s later', 'good, cinematic'),
    'hard_whoosh': ('a whoosh into a heavy double thud', 'good'),
    'instant_kill': ('one deep heavy blow', 'good'),
    'hard_punch': ('one deep body punch', 'good'),
    'huge_explosion': ('0.3 s ignition rise, a huge blast, 5 s rumble', 'good; 1 clipped sample'),
    'huge_gunshot': ('a big boomy shot, long tail', 'fair: hard-clipped (2259 samples, +1.4 dBTP), channels barely correlated'),
    'lake_waves': ('small waves lapping, close', 'fair: 24 kHz'),
    'metal_hit': ('two big steel hits, bounces, long ring', 'good'),
    'lethal_impact': ('one hard crack with body', 'good'),
    'metal_steps': ('16 steps on a hollow steel stair, ringing', 'fair: 24 kHz, room noise 23 dB under the steps'),
    'industrial': ('a slowly moving sub drone (22-46 Hz), 6.9 min', 'fair: almost nothing above 300 Hz; clipped (5502 samples)'),
    'weak_gunshot': ('a short muffled pop', 'good'),
    'body_fall_a': ('a body on a hard floor: two thumps', 'good'),
    'body_fall_b': ('a body on soft ground, settling', 'fair: 24 kHz, dull'),
    'weak_punch': ('a light slap-punch', 'fair: a 10 ms click (peaky); 6 clipped samples'),
}


def main():
    a = json.load(open(sys.argv[1]))
    recs = json.load(open(sys.argv[2]))
    print('| Source (user file) | What it is | Dur s | LUFS | dBTP | Clipped | L/R | 99.5 % under Hz | Quality |')
    print('|---|---|---|---|---|---|---|---|---|')
    for k, f in SOURCES.items():
        r = a[k]
        w, q = WHAT[k]
        print(f"| `{f}` | {w} | {r['dur']} | {r['lufs'] if r['lufs'] is not None else ''} | {r['truePeak']} | "
              f"{r['clipped']} | {r['lrCorr']} | {r['bw995']} | {q} |")
    print()
    print('| Asset (public/assets/audio/) | Keys | From | What | Dur s | Ch | Target | Measured | dBTP | norm | Processing |')
    print('|---|---|---|---|---|---|---|---|---|---|---|')
    for r in recs:
        keys = ', '.join(f'`{k}`' for k in [r['key']] + list(r.get('also') or []))
        print(f"| `{r['file']}` | {keys} | {r['src']} | {r['what']} | {r['dur']:.2f} | "
              f"{'stereo' if r['stereo'] else 'mono'} | {r['target']} ({r['measure']}) | {r['lufs']} | "
              f"{r['truePeak']} | {r['norm']} | {'; '.join(r['notes'])}; Opus {r['kbps']} kbps |")


if __name__ == '__main__':
    main()
