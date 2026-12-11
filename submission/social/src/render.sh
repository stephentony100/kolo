#!/usr/bin/env bash
# Render one HTML card to a PNG at its exact size (deviceScaleFactor 1).
#   bash render.sh <name> <width> <height> [out-name] [?query]
#   e.g. bash render.sh avatar 400 400      bash render.sh how-it-works 1080 1350 how-it-works-2 '?s=2'
# Reads src/<name>.html, writes ../<out-name or name>.png. Uses one named agent-browser session; close it with
#   agent-browser --session kolo-social close
set -euo pipefail
cd "$(dirname "$0")"
name=$1; w=$2; h=$3; out=${4:-$1}; q=${5:-}
export AGENT_BROWSER_SESSION=${AGENT_BROWSER_SESSION:-kolo-social}
url="file:///$(cygpath -m "$PWD/$name.html" 2>/dev/null || echo "$PWD/$name.html")$q"
agent-browser set viewport "$w" "$h" 1 >/dev/null
agent-browser open "$url" >/dev/null
agent-browser wait --fn "document.fonts.status === 'loaded' && !document.querySelector('[data-mark]')" >/dev/null
agent-browser wait 400 >/dev/null
agent-browser screenshot "../$out.png" >/dev/null
echo "rendered ../$out.png"
