"""Write docs/v2/reports/sfx_nov20.md tables from analysis.json + records.json (prose sections are in HEAD/TAIL files).
Usage: report.py analysis.json records.json head.md tail.md out.md"""
import json
import sys

WHAT = {
    'diesel_start': ('diesel car start, 8 takes (two mics, uncorrelated)', 'good; 4 takes rev hard'),
    'weak_start': ('tired engine: clicks, long crank, rough catch, idle', 'good'),
    'lambo_rev': ('supercar start and one big rev, then idle', 'good; 24 kHz source (top octave missing)'),
    'prop_start': ('prop plane starter, catch, run-up', 'good'),
    'jet_startup': ('fighter start: whine, light-off at 12.5 s, idle, shutdown', 'good; 42 clipped samples at light-off'),
    'jet_takeoff': ('fighter at full power, afterburner surges', 'good, dull (energy under 2 kHz)'),
    'jet_behind': ('fighter pass from behind', 'good; channels uncorrelated, R louder'),
    'jet_f106_flyby': ('jet roar, steady 5 s', 'fair: no pass envelope, very dull'),
    'jet_powerdown': ('turbine spool-down whine', 'good; L/R in opposite phase (sum cancels 6 dB)'),
    'explosion_plain': ('explosion, dark body', 'good; 727 clipped samples'),
    'explosion_debris': ('explosion with metal debris', 'good; 584 clipped samples'),
    'explosion_01': ('explosion with long rumble', 'poor top end: hard clipped (5026 samples, +3.9 dBTP), DC offset'),
    'car_crash': ('car crash: impact, crunch, settling', 'good'),
    'fire': ('fire roar and crackle, 15 s', 'good; DC offset'),
    'buzzer': ('game-show style "wrong" buzzer', 'usable as a door buzzer; 1 s silent head'),
    'keys': ('keys jingling, 10 bursts', 'good'),
    'metal_door': ('steel door: handle, rattle, slam, tail', 'good'),
    'locking_door': ('key turning a lock', 'good; R much louder, 2 clipped samples'),
    'scanner': ('LA police/fire scanner, 26 transmissions', 'good; 106 clipped samples, DC offset; speech partly intelligible'),
    'boat_diesel': ('fishing boat diesel', 'fair: 24 kHz, very dull (energy under 1.2 kHz)'),
    'boat_river': ('boat motor and water, on board', 'fair: 24 kHz, dull'),
    'boat_thai': ('longtail motor boat at speed (33 Hz firing, steady)', 'good, 24 kHz'),
    'jet_loop': ('jet engine roar loop', 'fair: 24 kHz, dull; DC offset'),
    'prop_loop': ('single-engine prop cruise (100 Hz)', 'good; DC offset'),
    'prop_distant': ('prop plane high overhead', 'good'),
    'prop_flyby_close': ('small prop plane flyby, close', 'good'),
    'swamp_night': ('swamp at night: crickets, cicadas (mono)', 'good'),
    'frogs': ('frogs croaking (sparse)', 'good; quiet (-33 LUFS)'),
    'radio_click': ('radio key-up click', 'good'),
}

ORIG = {
    'diesel_start': '54789481-car-start-engine-start-diesel-engine-car-start-490819.mp3',
    'radio_click': 'alexis_gaming_cam-radio-338296.mp3',
    'car_crash': 'dragon-studio-car-crash-sound-effect-376874.mp3',
    'explosion_plain': 'dragon-studio-explosion-effect-494317.mp3',
    'explosion_debris': 'dragon-studio-explosion-with-debris-494320.mp3',
    'frogs': 'dragon-studio-frogs-croaking-at-night-329855.mp3',
    'locking_door': 'dragon-studio-locking-door-454241.mp3',
    'prop_start': 'freesound_community-airplane-start-propeller-94940.mp3',
    'boat_river': 'freesound_community-boat-on-river-26388.mp3',
    'metal_door': 'freesound_community-closing-metal-door-44280.mp3',
    'boat_diesel': 'freesound_community-diesel-motor-on-fishing-boat-75321.mp3',
    'explosion_01': 'freesound_community-explosion_01-6225.mp3',
    'jet_f106_flyby': 'freesound_community-f-106-fly-by-98385.mp3',
    'jet_startup': 'freesound_community-f16-fighter-jet-start-upaif-14690.mp3',
    'jet_powerdown': 'freesound_community-jet-engine-powering-down-101014.mp3',
    'jet_loop': 'freesound_community-jet-loop-01-32474.mp3',
    'scanner': 'freesound_community-los-angeles-south-bay-police-and-fire-scanner-14646.mp3',
    'prop_distant': 'freesound_community-plane-flying-overhead-distant-70831.mp3',
    'prop_loop': 'freesound_community-prop-plane-14513.mp3',
    'swamp_night': 'freesound_community-swamp-at-night-with-crickets-and-cicadas2-27687.mp3',
    'boat_thai': 'freesound_community-thai-motor-boat-64851.mp3',
    'prop_flyby_close': 'kalsstockmedia-small-propeller-plane-flyby-341994 (close).mp3',
    'lambo_rev': 'lambo rev.mp3',
    'fire': 'maxhammarback-fire-sound-efftect-21991.mp3',
    'jet_takeoff': 'spinopel-fighter-jet-taking-off-442343.mp3',
    'weak_start': 'system:weak engine start up.mp3',
    'buzzer': 'u_ayf470ljcu-incorrect-buzzer-sound-147336.mp3',
    'jet_behind': 'u_xg7ssi08yr-fighter-jet-behind-355465.mp3',
    'keys': 'voicebosch-keys-jingling-199749.mp3',
}


def main():
    an = json.load(open(sys.argv[1]))
    recs = json.load(open(sys.argv[2]))
    head = open(sys.argv[3]).read()
    tail = open(sys.argv[4]).read()
    out = [head]
    out.append('## 1. Sources: measurements\n')
    out.append('Integrated loudness (BS.1770, LUFS), 4x-oversampled true peak, the loudest 50 ms RMS and when it')
    out.append('happens, the noise floor (5th percentile of the 50 ms RMS), DC offset, samples at full scale (clipping),')
    out.append('L/R correlation and the frequency under which 99.5 % of the energy sits (24 kHz sources stop at 12 kHz).\n')
    out.append('| Source | What it is | Dur s | LUFS | dBTP | Peak 50 ms @ s | Floor dB | DC | Clipped | L/R | 99.5 % under Hz | Quality |')
    out.append('|---|---|---|---|---|---|---|---|---|---|---|---|')
    for k in ORIG:
        a = an[k]
        w, q = WHAT[k]
        lu = '' if a['lufs'] is None else a['lufs']
        out.append(
            f"| `{ORIG[k]}` | {w} | {a['dur']:.1f} | {lu} | {a['truePeak']} | {a['rmsPeak50ms']} @ {a['peakAt']} | "
            f"{a['floor']} | {a['dc']:+.4f} | {a['clipped']} | {a['lrCorr']} | {a['bw995']} | {q} |"
        )
    out.append('\n## 2. Game assets\n')
    out.append('Levels measured on the encoded file (what the browser decodes). Loops: integrated LUFS; one-shots: the')
    out.append('loudest 100 ms (K-weighted), the bank convention of `audio-clean.md`. `norm` is the remaining gain in')
    out.append('`index.json` (about 1: the target is baked into the file unless that would push it over -1 dBTP).\n')
    out.append('| Asset (public/assets/audio/) | Bank key | From | Where it plays | Dur s | Ch | Target | Measured | dBTP | norm | Processing |')
    out.append('|---|---|---|---|---|---|---|---|---|---|---|')
    where = json.load(open(sys.argv[5])) if len(sys.argv) > 6 else {}
    for r in recs:
        ch = 'stereo' if r['stereo'] else 'mono'
        notes = '; '.join(r['notes'])
        out.append(
            f"| `{r['file']}` | `{r['key']}` | {r['src']} ({r['chan']}) | {where.get(r['key'], '')} | {r['dur']:.2f} | {ch} | "
            f"{r['target']} ({r['measure']}) | {r['lufs']} | {r['truePeak']} | {r['norm']} | {notes}; Opus {r['kbps']} kbps |"
        )
    out.append('\n## 3. Loops: loop points and seam checks\n')
    out.append('Seam = the largest 10 ms level step across the wrap when the loop plays twice, against the median and')
    out.append('95th percentile of the file\'s own 10 ms steps; wrap = the sample step at the wrap against the 99th')
    out.append('percentile sample step; the half-second levels either side of the wrap. Measured on the decoded Opus file.\n')
    out.append('| Loop | Start s | Length s | Cross-fade | Shape | Wave match | Seam step dB | File steps p50 / p95 dB | Wrap / p99 sample step | Level end / start dB | OK |')
    out.append('|---|---|---|---|---|---|---|---|---|---|---|')
    for r in recs:
        lp = r['loop']
        if not lp:
            continue
        sd = lp['seamDecoded']
        wc = '' if lp['waveCorr'] is None else lp['waveCorr']
        out.append(
            f"| `{r['file']}` | {lp['start']} | {lp['length']} | {lp['xfade']} s (corr {lp['xfCorr']}) | {lp['shape']} | {wc} | "
            f"{sd['seamStepDb']} | {sd['stepP50Db']} / {sd['stepP95Db']} | {sd['wrapSample']} / {sd['sampleStepP99']} | "
            f"{sd['halfSecondLevelsDb'][0]} / {sd['halfSecondLevelsDb'][1]} | {'yes' if sd['ok'] else 'no'} |"
        )
    out.append(tail)
    open(sys.argv[6] if len(sys.argv) > 6 else sys.argv[5], 'w').write('\n'.join(out) + '\n')


if __name__ == '__main__':
    main()
