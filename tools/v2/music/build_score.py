"""Cut, level and encode the story score (music_nov20): every cue below is cut from a track in the owner's music
library (Artlist and Epidemic Sound, licensed by the project owner; copies in Models/_Inbox/audio/music_nov20/src),
faded, loudness-normalized (two-pass EBU R128 to -16 LUFS / -2 dBTP, the level of the radio songs) and encoded
to Ogg Opus. Runtime: src/audio/score.v2.js. Report: docs/v2/reports/music_nov20.md.
Usage: python3 -I tools/v2/music/build_score.py [cue ...]   (no args = all cues)"""

import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[3]
SRC = ROOT / "Models/_Inbox/audio/music_nov20/src"
OUT = ROOT / "public/assets/audio/music"
A = "Artlist, licensed by the project owner"
E = "Epidemic Sound, licensed by the project owner"

# id: (folder, source file, start s, end s or None = track end, fade in s, fade out s, title, artist, license, kbps)
U = "../../music_nov21/src/"  # the user's own picks for scenes (Nov 21), copied from ~/Downloads
CUES = {
    # the user's picks (Nov 21): cut points from the user's rough marks, snapped by tools/v2/music/beats.py to the beat
    # (in just before a downbeat, out before the next beat would hit), with 20-80 ms fades in and 0.25-0.35 s out
    "intro_meeting_brown_plains": ("cutscene", U + "meeting_brown_plains.mp3", 0.0, 40.98, 0.5, 0.25, "Brown Plains", "Johan Glössner", A, 96),
    "intro_robbery_pulse_pressure": ("cutscene", U + "robbery_pulse_pressure.mp3", 12.03, 24.45, 0.03, 0.3, "Pulse Pressure", "Max Anson", A, 96),
    "intro_boat_dragonfly": ("cutscene", U + "boat_dragonfly.mp3", 0.0, 26.25, 0.02, 0.3, "Dragonfly", "Roots and Recognition", A, 96),
    # Nov 25: the next 16 beats of the user's boat-smuggling song, for the drop-plane chase (intro2.smuggling.chase)
    "intro_boat_dragonfly_b": ("cutscene", U + "boat_dragonfly.mp3", 26.25, 36.95, 0.02, 0.3, "Dragonfly", "Roots and Recognition", A, 96),
    "intro_swamp_2nd_street_shuffle": ("cutscene", U + "swamp_2nd_street_shuffle.mp3", 8.01, 24.45, 0.03, 0.3, "2nd Street Shuffle", "Roots and Recognition", A, 96),
    # the counselor meeting's bed (user, Nov 21): a later section of the same song, 26 beats from a strong beat to a strong
    # beat; Brown Plains crosses in at 17.0 s, on its beat at 86.98 s
    "counselor_ashes": ("cutscene", U + "jail_ashes_of_a_melody.mp3", 69.92, 88.40, 0.08, 0.3, "Ashes of a Melody", "Rand Aldo", A, 96),
    "jail_ashes_of_a_melody": ("score", U + "jail_ashes_of_a_melody.mp3", 0.0, 51.0, 0.05, 3.0, "Ashes of a Melody", "Rand Aldo", A, 96),
    "epic_golden_bloom": ("score", U + "epic_golden_bloom.mp3", 0.0, 41.45, 0.03, 0.35, "Ride of the Golden Bloom", "Dian Shuai", A, 96),
    "epic_success_flying_to_the_summit": ("score", U + "success_flying_to_the_summit.mp3", 17.18, 32.15, 0.03, 0.3, "Flying to the Summit", "Siddharth Parashar", A, 128),
    # the user's Frigga track (already in the game for the arrival intros, which are going away), its drop
    "yacht_arrival_frigga": ("score", "../../../../../public/assets/audio/music/cutscene/rural_frigga_do_you_really_wanna_be_in_love.mp3", 40.30, 77.40, 0.04, 0.3, "Do You Really Wanna Be in Love (Instrumental Version)", "Frigga", E, 96),
    # the intro (cutscene/)
    "open_street": ("cutscene", "Nightwaves - Heath Cantu.mp3", 3.2, 42.8, 0.6, 2.6, "Nightwaves", "Heath Cantu", E, 96),
    "robbery": ("cutscene", "Semo - On a Knife-Edge.mp3", 0, 165, 0.3, 4, "On a Knife-Edge", "Semo", A, 80),
    "chase": ("cutscene", "Anomy5 - MYSTERY.mp3", 0, 143, 0.05, 3, "MYSTERY", "Anomy5", A, 96),
    "arrest": ("cutscene", "Dismantle - Peter Sandberg.mp3", 6.6, 33.5, 0.4, 3.5, "Dismantle", "Peter Sandberg", E, 96),
    "counselor2": ("cutscene", "Yehezkel Raz - When the Sunrise.mp3", 0, 42, 1.0, 4.5, "When the Sunrise", "Yehezkel Raz", A, 96),
    "smuggle": ("cutscene", "Vice City - Ben Elson.mp3", 0, None, 0.05, 4, "Vice City", "Ben Elson", E, 96),
    "bales": ("cutscene", "Humid - Timothy Infinite.mp3", 0, None, 0.5, 4, "Humid", "Timothy Infinite", E, 80),
    "glades": ("cutscene", "Following On - Brendon Moeller.mp3", 0, 170, 1.0, 4, "Following On", "Brendon Moeller", E, 80),
    "swamp": ("cutscene", "Mars Adventure - Brendon Moeller.mp3", 0, 170, 2.0, 4, "Mars Adventure", "Brendon Moeller", E, 80),
    "rescue": ("cutscene", "Wrath - AGST.mp3", 0, None, 0.2, 4, "Wrath", "AGST", E, 96),
    "flight": ("cutscene", "Epic Sunset in the Rearview Mirror - Oh the City.mp3", 0, None, 0.3, 4, "Epic Sunset in the Rearview Mirror", "Oh the City", E, 96),
    "home": ("cutscene", "Out of Flux - nightblue.mp3", 0, 75, 0.5, 10, "nightblue", "Out of Flux", A, 96),
    # the rest of the story and the open world (score/)
    "brief_a": ("score", "Callisto 8 - Ben Elson.mp3", 0, 70, 0.5, 6, "Callisto 8", "Ben Elson", E, 80),
    "brief_b": ("score", "Crossing That Bridge - Brendon Moeller.mp3", 0, 70, 1.0, 6, "Crossing That Bridge", "Brendon Moeller", E, 80),
    "action_a": ("score", "Matrix - BLUE STEEL.mp3", 0, None, 0.05, 3, "Matrix", "BLUE STEEL", E, 96),
    "action_b": ("score", "Hadouken - Lupus Nocte.mp3", 0, None, 0.05, 4, "Hadouken", "Lupus Nocte", E, 96),
    "action_c": ("score", "ZISO - Thank God You Left.mp3", 0, None, 0.05, 4, "Thank God You Left", "ZISO", A, 96),
    "sting_fail": ("score", "Weapon of Choice - Fabien Tell.mp3", 106.3, 111.6, 0.15, 2.4, "Weapon of Choice", "Fabien Tell", E, 128),
    "sting_busted": ("score", "Grisly Brill - Venom.mp3", 173.5, 182, 0.15, 4, "Venom", "Grisly Brill", A, 128),
    "sting_hospital": ("score", "Yehezkel Raz - Ballerina.mp3", 0, 9.8, 0.1, 3, "Ballerina", "Yehezkel Raz", A, 128),
}


def dur(path):
    p = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        capture_output=True,
        text=True,
    )
    return float(p.stdout.strip())


def build(cid):
    folder, src, t0, t1, fin, fout, title, artist, lic, kbps = CUES[cid]
    path = SRC / src
    if t1 is None:
        t1 = dur(path)
    length = t1 - t0
    chain = "afade=t=in:st=0:d=%.2f,afade=t=out:st=%.2f:d=%.2f" % (fin, max(0, length - fout), fout)
    trim = ["-ss", "%.3f" % t0, "-t", "%.3f" % length, "-i", str(path)]
    p = subprocess.run(
        ["ffmpeg", "-nostats", "-hide_banner", *trim, "-af", chain + ",loudnorm=I=-16:TP=-2:LRA=11:print_format=json", "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    m = json.loads(re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", p.stderr).group(0))
    ln = (
        "loudnorm=I=-16:TP=-2:LRA=11:measured_I=%s:measured_TP=%s:measured_LRA=%s:measured_thresh=%s:offset=%s:linear=true"
        % (m["input_i"], m["input_tp"], m["input_lra"], m["input_thresh"], m["target_offset"])
    )
    dst = OUT / folder / (cid + ".ogg")
    dst.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["ffmpeg", "-y", "-nostats", "-hide_banner", "-loglevel", "error", *trim, "-af", chain + "," + ln + ",aresample=48000",
         "-vn", "-ac", "2", "-c:a", "libopus", "-b:a", "%dk" % kbps, "-vbr", "on", str(dst)],
        check=True,
    )
    # check: integrated loudness and true peak of the result
    q = subprocess.run(
        ["ffmpeg", "-nostats", "-hide_banner", "-i", str(dst), "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True,
        text=True,
    ).stderr[-900:]
    li = re.search(r"I:\s+(-?[\d.]+) LUFS", q)
    tp = re.search(r"Peak:\s+(-?[\d.]+) dBFS", q)
    print(
        "%-15s %6.1fs  in %6s LUFS -> %s LUFS, peak %s dBTP, %4.0f KB  (%s, %s)"
        % (cid, length, m["input_i"], li.group(1) if li else "?", tp.group(1) if tp else "?", dst.stat().st_size / 1024, title, artist),
        flush=True,
    )


if __name__ == "__main__":
    for cid in sys.argv[1:] or list(CUES):
        build(cid)
