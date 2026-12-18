#!/bin/bash
# Keep the website unchanged. Run with the Astro dev server on port 4397.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$PWD/../personal-website/node_modules/node/bin:$PATH"
export FILM_FAST=1 FILM_FPS=60
unset FILM_WIDTH
dir=media/plane-study/depth-tests
mkdir -p "$dir"
inputs=()
for id in b contrast perspective high; do
  clip="$dir/plane-$id-square.mp4"
  if [[ "$id" == b && -s media/plane-study/review/b.mp4 && ${REFILM:-0} != 1 ]]; then
    clip=media/plane-study/review/b.mp4
  elif [[ ! -s "$clip" || ${REFILM:-0} == 1 ]]; then
    node recording/render.mjs --quality hd --format square --take "plane-$id" --output "$dir"
  fi
  inputs+=(-threads 2 -i "$clip")
done
font="/System/Library/Fonts/Supplemental/Arial.ttf"
label() {
  printf "drawtext=fontfile='%s':text='%s':fontsize=31:x=36:y=34:fontcolor=0xc4d2ff" "$font" "$1"
}
ffmpeg -v error -nostdin -y -xerror "${inputs[@]}" -filter_complex_threads 4 -filter_complex "
  [0:v]$(label 'B   Original')[a];
  [1:v]$(label '1   Solid and dashed axes')[b];
  [2:v]$(label '2   Added perspective')[c];
  [3:v]$(label '3   Higher and faster')[d];
  [a][b][c][d]xstack=inputs=4:layout=0_0|w0_0|0_h0|w0_h0:shortest=1,
    drawbox=x=1079:y=0:w=2:h=ih:color=0x20232b:t=fill,
    drawbox=x=0:y=1079:w=iw:h=2:color=0x20232b:t=fill[grid]
" -map '[grid]' -an -c:v libx264 -threads 5 -preset veryfast -crf 12 -pix_fmt yuv420p \
  -colorspace bt709 -color_trc bt709 -color_primaries bt709 -movflags +faststart "$dir/depth-comparison.mp4"
if [[ ${PREVIEW_ONLY:-0} != 1 && ( ! -s "$dir/plane-high-square-3840w.mp4" || ${REFILM:-0} == 1 ) ]]; then
  FILM_WIDTH=3840 node recording/render.mjs --take plane-high --format square --output "$dir"
fi
