"""Add the Nov 20 (night) assets to the banks' index.json.

- REPLACE keys (the synthesized gore stand-ins) get exactly the new files; stand-in files no longer listed are deleted.
- APPEND keys get the new files added after their existing variants (punch_heavy, explosion_car, the bodyfall_*).
- Every other key is created. A record's 'also' list adds the same file to more keys (one body fall on four surfaces).
- SKIP: files rendered for a comparison only (kept out of the banks; see the report).
Usage: merge_index.py RECORDS.json AUDIO_ROOT"""
import json
import os
import sys

SOURCE = "the user's Nov 20 (night) downloads, see CREDITS.md: sfx nov20b"
REPLACE = {'bone_snap', 'bone_crack', 'body_car_hit', 'blood_spatter'}
SKIP = set(sys.argv[3:])  # files to leave out, e.g. combat/gun_sniper_07.ogg
TYPE = {'water_lap': 'positional_loop'}


def main():
    recs = json.load(open(sys.argv[1]))
    root = sys.argv[2]
    by_cat = {}
    for r in recs:
        if r['file'] in SKIP:
            continue
        cat, f = r['file'].split('/')
        by_cat.setdefault(cat, []).append((f, r))
    for cat, items in by_cat.items():
        ip = os.path.join(root, cat, 'index.json')
        idx = json.load(open(ip))
        replaced = set()
        for f, r in items:
            for k in [r['key']] + list(r.get('also') or []):
                e = idx.get(k)
                if k in REPLACE and k not in replaced:
                    old = set(e['files']) if e else set()
                    e = idx[k] = dict(files=[], loop=False, gain=1, norm=[], lufs=[], target=r['target'],
                                      measure=r['measure'], source=SOURCE)
                    replaced.add(k)
                    keep = {ff for ff, rr in items if rr['key'] == k}
                    for ff in old - keep:
                        try:
                            os.unlink(os.path.join(root, cat, ff))
                            print('removed stand-in', cat + '/' + ff)
                        except OSError:
                            pass
                if e is None:
                    e = idx[k] = dict(files=[], loop=r['kind'] == 'loop', gain=1, norm=[], lufs=[],
                                      target=r['target'], measure=r['measure'])
                    if cat == 'ambience':
                        e['stereo'] = r['stereo']
                        e['type'] = TYPE.get(k, 'bed' if r['kind'] == 'loop' else 'oneshot')
                    e['source'] = SOURCE
                if f in e['files']:
                    i = e['files'].index(f)
                    e['norm'][i] = r['norm']
                    e['lufs'][i] = r['lufs']
                else:
                    e['files'].append(f)
                    e['norm'].append(r['norm'])
                    e['lufs'].append(r['lufs'])
                if r['loop']:
                    e['loopNote'] = (f"seamless loop cut by waveform / level match, {r['loop']['shape']} "
                                     f"cross-fade {r['loop']['xfade']} s")
        tmp = ip + '.tmp'
        with open(tmp, 'w') as fh:
            json.dump(idx, fh, indent=1)
            fh.write('\n')
        json.load(open(tmp))
        os.replace(tmp, ip)
        print(cat, 'keys now', len(idx))


if __name__ == '__main__':
    main()
