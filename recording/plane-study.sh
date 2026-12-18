#!/bin/bash
# Prerequisites as for npm run film, and a local Astro server on port 4397.
# By default, reuse existing masters. REFILM=1 rebuilds them from scratch.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$PWD/../personal-website/node_modules/node/bin:$PATH"
export FILM_WIDTH=3840 FILM_FAST=1 FILM_FPS=60
dir=media/plane-study
mkdir -p "$dir/review"
inputs=()
for id in b depth d a c; do
  master="$dir/plane-$id-square-3840w.mp4"
  if [[ ! -s "$master" || ${REFILM:-0} == 1 ]]; then
    node recording/render.mjs --take "plane-$id" --format square --output "$dir"
  fi
  specs=$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height,avg_frame_rate,nb_frames -of csv=p=0 "$master")
  if [[ "$specs" != "3840,3840,60/1,720" ]]; then
    echo "Unexpected format $specs in $master" >&2
    exit 1
  fi
  # The 1080p review copies keep the original frame timing on smaller displays.
  copy="$dir/review/$id.mp4"
  if [[ ! -s "$copy" || "$master" -nt "$copy" ]]; then
    ffmpeg -y -v error -nostdin -xerror -threads 3 -i "$master" -an \
      -vf "scale=1080:1080:flags=lanczos" -c:v libx264 -preset fast -crf 12 -threads 4 \
      -pix_fmt yuv420p -colorspace bt709 -color_trc bt709 -color_primaries bt709 -movflags +faststart "$copy"
  fi
done
for id in a b c d; do inputs+=(-threads 2 -i "$dir/review/$id.mp4"); done
# Only the comparison gets labels. Each source plays at native speed.
font="/System/Library/Fonts/Supplemental/Arial.ttf"
bold="/System/Library/Fonts/Supplemental/Arial Bold.ttf"
legend() {
  printf "drawtext=fontfile='%s':text='%s':fontsize=35:x=38:y=36:fontcolor=0xc4d2ff,drawtext=fontfile='%s':text='%s':fontsize=28:x=84:y=40:fontcolor=0xb2bacc" "$bold" "$1" "$font" "$2"
}
ffmpeg -v error -nostdin -y -xerror "${inputs[@]}" -filter_complex_threads 4 -filter_complex "
  [0:v]$(legend A '5°/s')[a];
  [1:v]$(legend B '12°/s')[b];
  [2:v]$(legend C '20°/s')[c];
  [3:v]$(legend D '12°/s  +  tilt')[d];
  [a][b][c][d]xstack=inputs=4:layout=0_0|w0_0|0_h0|w0_h0:shortest=1,
    drawbox=x=1079:y=0:w=2:h=ih:color=0x20232b:t=fill,
    drawbox=x=0:y=1079:w=iw:h=2:color=0x20232b:t=fill[grid]
" -map '[grid]' -an -c:v libx264 -threads 6 -preset fast -crf 13 -pix_fmt yuv420p \
  -colorspace bt709 -color_trc bt709 -color_primaries bt709 -movflags +faststart "$dir/compare.mp4"

ffmpeg -v error -nostdin -y -xerror -threads 2 -i "$dir/review/b.mp4" -threads 2 -i "$dir/review/depth.mp4" -filter_complex "
  [0:v]$(legend B 'Original axes')[native];
  [1:v]$(legend B 'Faded behind the plane')[depth];
  [native][depth]hstack=inputs=2:shortest=1,drawbox=x=1079:y=0:w=2:h=ih:color=0x20232b:t=fill[pair]
" -map '[pair]' -an -c:v libx264 -threads 6 -preset fast -crf 12 -pix_fmt yuv420p \
  -colorspace bt709 -color_trc bt709 -color_primaries bt709 -movflags +faststart "$dir/compare-axes.mp4"
