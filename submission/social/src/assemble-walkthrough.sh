#!/usr/bin/env bash
# Joins the walkthrough scenes (work/wt/*.mp4, from screencast.mjs + frames-to-mp4.mjs, the landing still and the
# end card from capture.mjs) into ../app-walkthrough-16x9.mp4 with short crossfades.
set -euo pipefail
cd "$(dirname "$0")/../work/wt"
# scene file, trim start, max length
scenes=("landing.mp4 0 4.5" "home.mp4 0 8.4" "goal.mp4 0 13" "circle.mp4 1.2 10.2" "mainnet.mp4 0 5.6" "end.mp4 0 4.2")
F=0.4
inputs=(); filter=""; off=0; prev=""
for i in "${!scenes[@]}"; do
  read -r f ss len <<<"${scenes[$i]}"
  d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f")
  len=$(awk -v d="$d" -v s="$ss" -v l="$len" 'BEGIN{x=d-s; print (x<l?x:l)}')
  inputs+=(-ss "$ss" -t "$len" -i "$f")
  filter+="[$i:v]fps=30,format=yuv420p,setpts=PTS-STARTPTS[v$i];"
  if [ "$i" -eq 0 ]; then prev="v0"; off=$(awk -v l="$len" -v f=$F 'BEGIN{print l-f}');
  else
    filter+="[$prev][v$i]xfade=transition=fade:duration=$F:offset=$off[x$i];"
    prev="x$i"; off=$(awk -v o="$off" -v l="$len" -v f=$F 'BEGIN{print o+l-f}')
  fi
done
ffmpeg -v error -y "${inputs[@]}" -filter_complex "${filter%;}" -map "[$prev]" -r 30 \
  -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -movflags +faststart -an ../../app-walkthrough-16x9.mp4
ffprobe -v error -show_entries format=duration -of csv=p=0 ../../app-walkthrough-16x9.mp4
