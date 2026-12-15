#!/usr/bin/env bash
# Run with ./scripts/prepare-media.sh [directory containing both private MP4s].
# Defaults to the original local KartLab/ export. Requires FFmpeg with libx264.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd -P)
src=${1:-"$root/KartLab"}
out="$root/docs/analyst"
mkdir -p "$out"
for file in onboard.mp4 fastest-lap.mp4; do
  [[ -f "$src/$file" ]] || { echo "Missing local input: $src/$file" >&2; exit 1; }
  if [[ "$src/$file" -ef "$out/$file" ]]; then
    echo "Refusing to overwrite source video: $src/$file" >&2
    exit 1
  fi
done
tmp=$(mktemp -d "${TMPDIR:-/tmp}/kartlab-media.XXXXXXXX")
cleanup() {
  local scratch
  for scratch in "$tmp"/*; do
    if [[ -f "$scratch" ]]; then unlink "$scratch"; fi
  done
  rmdir "$tmp"
}
trap cleanup EXIT

# Keep the seven timed laps on their original time base. Replace the first
# 69 seconds with black frames and silence, then stop before the pit return.
# Short fades keep the AAC boundary clean without shifting audio samples.
onboard=(
  -vf "trim=start=69:end=501,setpts=PTS-STARTPTS,tpad=start_duration=69:color=black"
  -b:v 648k -g 10 -sc_threshold 0
)
race_audio="atrim=end=501,afade=t=in:st=69.04:d=0.08,afade=t=out:st=500.92:d=0.08,asetpts=N/SR/TB"

# Two passes keep download sizes predictable even with rapid head turns.
encode() {
  local file=$1
  local -a video audio common
  if [[ "$file" == onboard.mp4 ]]; then
    video=("${onboard[@]}")
    audio=(-af "$race_audio" -c:a aac -b:a 96k)
  else
    video=(-b:v 2550k -g 30 -sc_threshold 0)
    audio=(-c:a copy)
  fi
  common=(
    -hide_banner -loglevel error -nostdin -y -i "$src/$file"
    -map 0:v:0 -map_metadata -1 -map_chapters -1
    -c:v libx264 -preset medium -pix_fmt yuv420p -fps_mode passthrough
    -passlogfile "$tmp/$file" "${video[@]}"
  )
  echo "Preparing $file"
  ffmpeg "${common[@]}" -pass 1 -an -f null /dev/null
  ffmpeg "${common[@]}" -pass 2 -map 0:a:0 "${audio[@]}" \
    -bsf:v filter_units=remove_types=6 -fflags +bitexact -movflags +faststart "$tmp/$file"
  ffmpeg -hide_banner -loglevel error -nostdin -xerror -i "$tmp/$file" -f null /dev/null
  [[ $(wc -c <"$tmp/$file") -lt 50331648 ]] || { echo "Oversized $file" >&2; exit 1; }
}
encode onboard.mp4
encode fastest-lap.mp4
mv "$tmp/onboard.mp4" "$tmp/fastest-lap.mp4" "$out/"
