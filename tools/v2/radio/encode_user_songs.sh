#!/bin/sh
# Radio copies of the owner's own songs (club, theme, cutscene) for the car-radio stations.
# Two-pass EBU R128 loudnorm to -16 LUFS / -1.5 dBTP (the level of the CC BY stations), Ogg Opus 96 kbps,
# into public/assets/audio/music/user/. The originals stay where they are (club DJ, loading screen, cutscene).
# Usage: sh tools/v2/radio/encode_user_songs.sh
set -e
cd "$(dirname "$0")/../../.."
M=public/assets/audio/music
OUT=$M/user
mkdir -p "$OUT"

encode() {
  src="$1"
  dst="$2"
  stats=$(ffmpeg -nostats -hide_banner -i "$src" \
    -af loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
  ii=$(echo "$stats" | sed -n 's/.*"input_i" : "\(.*\)",/\1/p')
  itp=$(echo "$stats" | sed -n 's/.*"input_tp" : "\(.*\)",/\1/p')
  ilra=$(echo "$stats" | sed -n 's/.*"input_lra" : "\(.*\)",/\1/p')
  ith=$(echo "$stats" | sed -n 's/.*"input_thresh" : "\(.*\)",/\1/p')
  off=$(echo "$stats" | sed -n 's/.*"target_offset" : "\(.*\)"/\1/p')
  ffmpeg -y -nostats -hide_banner -loglevel error -i "$src" \
    -af "loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=$ii:measured_TP=$itp:measured_LRA=$ilra:measured_thresh=$ith:offset=$off:linear=true,aresample=48000" \
    -ac 2 -c:a libopus -b:a 96k -vbr on "$OUT/$dst"
  echo "$dst  in $ii LUFS"
}

for f in $M/club_licensed/club_song_*.mp3; do
  b=$(basename "$f" .mp3)
  encode "$f" "$b.ogg"
done
encode $M/theme/loading_mindme_sleepwalking.mp3 mindme_sleepwalking.ogg
encode $M/theme/port_solana_theme.aac port_solana_theme.ogg
encode $M/cutscene/rural_frigga_do_you_really_wanna_be_in_love.mp3 frigga_do_you_really_wanna_be_in_love.ogg
