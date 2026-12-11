#!/usr/bin/env bash
# Builds one video from captured frames + its timing spec:
#   bash build-video.sh <frames-dir> <spec.json|timeline.js> <out.mp4>
# frames-dir holds f00000.jpg… at 30 fps (capture.mjs; teaser/explainer with REMAP from the spec's "remap").
# The soundtrack comes from mix-audio.mjs (Mixkit music at -16 LUFS plus timed Mixkit sound effects).
set -euo pipefail
cd "$(dirname "$0")"
frames=$1; spec=$2; out=$3
tmp=../work/out; mkdir -p "$tmp"
base=$(basename "$out" .mp4)
ffmpeg -v error -y -framerate 30 -i "$frames/f%05d.jpg" -vf "scale=in_range=pc:out_range=tv,format=yuv420p" -color_range tv -c:v libx264 -preset slow -crf 19 -r 30 -an "$tmp/$base-v.mp4"
node mix-audio.mjs "$spec" "$tmp/$base.m4a"
ffmpeg -v error -y -i "$tmp/$base-v.mp4" -i "$tmp/$base.m4a" -map 0:v -map 1:a -c copy -shortest -movflags +faststart "$out"
ffprobe -v error -show_entries format=duration,size -of csv=p=0 "$out"
