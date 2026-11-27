"""Add the owner's songs (music/user/, made by encode_user_songs.sh) to the radio stations in
public/assets/audio/music/index.json: two new stations built around them (Pulse 104.7, Deep Water 96.1)
and a few songs mixed into the CC BY stations. Safe to re-run: user tracks are replaced, not duplicated.
Usage: python3 tools/v2/radio/build_stations.py
"""

import json
import pathlib
import re
import subprocess

ROOT = pathlib.Path(__file__).resolve().parents[3]
MUSIC = ROOT / "public/assets/audio/music"
INDEX = MUSIC / "index.json"

ES = "Epidemic Sound, licensed by the project owner"
SONGS = {
    "club_song_1_fast_dark": ("Club Song 1 (Fast, Dark)", "Epidemic Sound", ES),
    "club_song_2_dark_grimey": ("Club Song 2 (Dark, Grimey)", "Epidemic Sound", ES),
    "club_song_3_deep_euphoric": ("Club Song 3 (Deep, Euphoric)", "Epidemic Sound", ES),
    "club_song_4_groovy_deep": ("Club Song 4 (Groovy, Deep)", "Epidemic Sound", ES),
    "club_song_5_deep_modern": ("Club Song 5 (Deep, Modern)", "Epidemic Sound", ES),
    "club_song_6_funky_fun": ("Club Song 6 (Funky, Fun)", "Epidemic Sound", ES),
    "club_song_7_intense_deep_electric": ("Club Song 7 (Intense, Electric)", "Epidemic Sound", ES),
    "club_song_8_deep_simple": ("Club Song 8 (Deep, Simple)", "Epidemic Sound", ES),
    "club_song_9_simple_disco": ("Club Song 9 (Simple, Disco)", "Epidemic Sound", ES),
    "club_song_10_dark_edm": ("Club Song 10 (Dark, EDM)", "Epidemic Sound", ES),
    "club_song_11_hard_dubstep": ("Club Song 11 (Hard, Dubstep)", "Epidemic Sound", ES),
    "mindme_sleepwalking": ("Sleepwalking (Instrumental)", "Mindme", ES),
    "frigga_do_you_really_wanna_be_in_love": (
        "Do You Really Wanna Be in Love (Instrumental)",
        "Frigga",
        ES,
    ),
    "port_solana_theme": (
        "Port Solana Theme",
        "Southline",
        "Written for the game by a friend of the project owner, used with permission",
    ),
}

# New stations: user songs first, a couple of the CC BY tracks between them.
NEW = [
    {
        "id": "pulse",
        "name": "Pulse 104.7",
        "genre": "Club and EDM after dark",
        "color": "#e8336d",
        "order": [
            "u:club_song_10_dark_edm",
            "u:club_song_1_fast_dark",
            "neon/chase_pulse.ogg",
            "u:club_song_7_intense_deep_electric",
            "u:club_song_2_dark_grimey",
            "neon/cyborg_ninja.ogg",
            "u:club_song_11_hard_dubstep",
        ],
    },
    {
        "id": "deepwater",
        "name": "Deep Water 96.1",
        "genre": "Deep house by the bay",
        "color": "#2ec4b6",
        "order": [
            "u:club_song_3_deep_euphoric",
            "u:club_song_5_deep_modern",
            "lowtide/chill_wave.ogg",
            "u:club_song_8_deep_simple",
            "u:club_song_4_groovy_deep",
            "lowtide/dream_culture.ogg",
            "u:club_song_9_simple_disco",
        ],
    },
]
# User songs mixed into the CC BY stations: (station, song, insert position)
MIX = [
    ("latin", "frigga_do_you_really_wanna_be_in_love", 3),
    ("neon", "port_solana_theme", 2),
    ("neon", "club_song_6_funky_fun", 6),
    ("lowtide", "mindme_sleepwalking", 3),
]


def probe(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
        capture_output=True,
        text=True,
        check=True,
    )
    return round(float(out.stdout.strip()), 2)


def loudness(path):
    out = subprocess.run(
        ["ffmpeg", "-nostats", "-i", path, "-af", "ebur128", "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    m = re.findall(r"I:\s+(-?[\d.]+) LUFS", out.stderr)
    return float(m[-1]) if m else None


def user_track(key):
    title, artist, lic = SONGS[key]
    f = f"user/{key}.ogg"
    return {
        "file": f,
        "title": title,
        "artist": artist,
        "dur": probe(MUSIC / f),
        "lufs": loudness(MUSIC / f),
        "license": lic,
        "user": True,
    }


def main():
    idx = json.loads(INDEX.read_text())
    stations = [s for s in idx["stations"] if s["id"] not in {n["id"] for n in NEW}]
    by_file = {}
    for s in stations:
        s["tracks"] = [t for t in s["tracks"] if not t.get("user")]
        for t in s["tracks"]:
            by_file[t["file"]] = t
    for st_id, key, pos in MIX:
        s = next(x for x in stations if x["id"] == st_id)
        s["tracks"].insert(min(pos, len(s["tracks"])), user_track(key))
    for n in NEW:
        tracks = []
        for item in n["order"]:
            if item.startswith("u:"):
                tracks.append(user_track(item[2:]))
            else:
                tracks.append(dict(by_file[item]))
        stations.append({k: v for k, v in n.items() if k != "order"} | {"tracks": tracks})
    idx["stations"] = stations
    idx["license"] = (
        "Kevin MacLeod (incompetech.com), CC BY 4.0, and the project owner's licensed songs"
        " (music/user/); see CREDITS.md"
    )
    idx["crossfade"] = 4
    INDEX.write_text(json.dumps(idx, indent=1) + "\n")
    for s in stations:
        n_user = sum(1 for t in s["tracks"] if t.get("user"))
        print(s["id"], s["name"], len(s["tracks"]), "tracks,", n_user, "user")


main()
