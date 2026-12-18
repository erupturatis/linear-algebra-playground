#!/bin/bash
# Render the square camera comparison with the local Astro site running.
# REFILM=1 refreshes the clips. PREVIEW_ONLY=1 skips the large master.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$PWD/../personal-website/node_modules/node/bin:$PATH"
export FILM_FAST=1 FILM_FPS=60
unset FILM_WIDTH
dir=media/plane-study/framing
mkdir -p "$dir"
inputs=()
for id in high room full; do
  folder="$dir"
  if [[ "$id" == high ]]; then folder=media/plane-study/depth-tests; fi
  clip="$folder/plane-$id-square.mp4"
  if [[ ! -s "$clip" || ${REFILM:-0} == 1 ]]; then
    node recording/render.mjs --quality hd --format square --take "plane-$id" --output "$folder"
  fi
  inputs+=(-threads 2 -i "$clip")
done
label() {
  printf "drawtext=fontfile='/System/Library/Fonts/Supplemental/Arial.ttf':text='%s':fontsize=32:x=32:y=30:fontcolor=0xc4d2ff" "$1"
}
ffmpeg -v error -y -nostdin -xerror "${inputs[@]}" -filter_complex "
  [0:v]$(label 'Original')[a];
  [1:v]$(label 'Slight pullback')[b];
  [2:v]$(label 'Full plane')[c];
  [a][b][c]hstack=inputs=3:shortest=1,
    drawbox=x=1079:y=0:w=2:h=ih:color=0x20232b:t=fill,
    drawbox=x=2159:y=0:w=2:h=ih:color=0x20232b:t=fill[v]
" -map '[v]' -an -c:v libx264 -preset veryfast -crf 13 -threads 5 -colorspace bt709 -color_trc bt709 \
  -color_primaries bt709 -pix_fmt yuv420p -movflags +faststart "$dir/compare.mp4"
if [[ ${PREVIEW_ONLY:-0} != 1 && ( ! -s "$dir/plane-full-square-3840w.mp4" || ${REFILM:-0} == 1 ) ]]; then
  FILM_WIDTH=3840 node recording/render.mjs --take plane-full --format square --output "$dir"
fi
