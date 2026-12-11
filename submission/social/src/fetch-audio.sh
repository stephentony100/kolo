#!/usr/bin/env bash
# Downloads the music bed and the sound effects into ../audio (they are not in git: the Mixkit licenses do not allow
# redistributing the items on their own). Sources and licenses: ../audio/AUDIO-LICENSES.md.
set -euo pipefail
cd "$(dirname "$0")/../audio"
mkdir -p sfx
curl -fsSL -o mixkit-lets-play-africa-1084.mp3 https://assets.mixkit.co/music/1084/1084.mp3
for id in 1489 1109 2003 3109 867 2633; do
  curl -fsSL -o "sfx/$id.wav" "https://assets.mixkit.co/active_storage/sfx/$id/$id.wav"
done
ls -l mixkit-lets-play-africa-1084.mp3 sfx
