"""Add the Nov 20 assets to the banks' index.json (key -> files, loop, norm, lufs, target, measure).

New keys are created; existing keys (crash_heavy, crash_medium, diesel_start) get the new files appended.
v10_start also gets the supercar start (v12_start_01) as a second variant.
Usage: merge_index.py RECORDS.json AUDIO_ROOT"""
import json
import os
import sys

SOURCE = 'Pixabay (Pixabay Content License), see CREDITS.md: sfx nov20'


def main():
    recs = json.load(open(sys.argv[1]))
    root = sys.argv[2]
    by_cat = {}
    for r in recs:
        cat, f = r['file'].split('/')
        by_cat.setdefault(cat, []).append((f, r))
    for cat, items in by_cat.items():
        ip = os.path.join(root, cat, 'index.json')
        idx = json.load(open(ip))
        for f, r in items:
            k = r['key']
            e = idx.get(k)
            if e is None:
                e = idx[k] = dict(files=[], loop=r['kind'] == 'loop', gain=1, norm=[], lufs=[],
                                  target=r['target'], measure=r['measure'])
                if cat == 'ambience':
                    e['stereo'] = r['stereo']
                    e['type'] = 'bed' if r['kind'] == 'loop' else 'oneshot'
                e['source'] = SOURCE
            if f in e['files']:
                i = e['files'].index(f)
                e['norm'][i] = r['norm']
                e['lufs'][i] = r['lufs']
            else:
                e['files'].append(f)
                e['norm'].append(r['norm'])
                e['lufs'].append(r['lufs'])
            if r.get('meta', {}) and r['meta'].get('f0'):
                e['f0'] = r['meta']['f0']
            if r['loop']:
                e['loopNote'] = (f"seamless loop cut by waveform / level match, {r['loop']['shape']} "
                                 f"cross-fade {r['loop']['xfade']} s")
        if cat == 'vehicles' and 'v10_start' in idx and 'v12_start' in idx:
            e = idx['v10_start']
            src = idx['v12_start']
            if 'v12_start_01.ogg' not in e['files']:
                e['files'].append('v12_start_01.ogg')
                e['norm'].append(src['norm'][0])
                e['lufs'].append(src['lufs'][0])
        tmp = ip + '.tmp'
        with open(tmp, 'w') as fh:
            json.dump(idx, fh, indent=1)
            fh.write('\n')
        json.load(open(tmp))
        os.replace(tmp, ip)
        print(cat, 'keys now', len(idx))


if __name__ == '__main__':
    main()
