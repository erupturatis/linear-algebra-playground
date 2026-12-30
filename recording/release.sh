#!/bin/bash
# Rebuild the campaign from the playground. REFILM=1 refreshes the source takes.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$PWD/../personal-website/node_modules/node/bin:$PATH"
out=media/launch
build="$out/build"
verify() {
  python3 - <<'PY'
from pathlib import Path
import json,subprocess
root=Path("media/launch")
for folder, names, w,h,fps,audio in [
    ('masters',['column-basis-3d-square-3840w','shadow-square-3840w'],3840,3840,60,False),
    ('X',['01-two-columns','02-one-shadow','03-playground'],1080,1080,30,False),
    ('Shorts',['01-basis','02-circle','03-shadow','04-kernel'],2160,3840,60,True),
    ('YouTube',['Where-can-Ax-go-4K'],3840,2160,30,True),
]:
    for name in names:
        file=root/folder/(name+'.mp4')
        info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_chapters','-of','json',file]))
        video=next(s for s in info['streams'] if s['codec_type']=='video')
        assert (video['width'],video['height'],video['avg_frame_rate'],video['codec_name'])==(w,h,f'{fps}/1','h264'), file
        assert any(s['codec_type']=='audio' for s in info['streams'])==audio,file
        if folder=='YouTube':
            assert len(info['chapters'])==10 and int(video['nb_frames'])==5700
        print(file, video['duration'])
assert (root/'YouTube/Thumbnail.png').stat().st_size>0
PY
}
if [[ ${1:-} == check ]]; then verify; exit; fi
mkdir -p "$out"/{build,masters,review,X,YouTube,Shorts}
export FILM_FAST=1 FILM_FPS=60
url=http://127.0.0.1:4397/work/linear-algebra/
capture() {
  local take=$1 layout=$2 file=$3
  shift 3
  if [[ -s "$file" && ${REFILM:-0} != 1 ]]; then return; fi
  if ! curl -fs --max-time 4 "$url" >/dev/null; then
    (cd ../personal-website && exec node node_modules/astro/bin/astro.mjs dev --host 127.0.0.1 --port 4397) >"$build/astro.log" 2>&1 &
    server=$!
    trap 'kill "$server" 2>/dev/null || true' EXIT
    for i in {1..40}; do
      if curl -fs --max-time 2 "$url" >/dev/null; then break; fi
      sleep 1
    done
    curl -fsS --max-time 5 "$url" >/dev/null
  fi
  node recording/render.mjs --take "$take" --format "$layout" --output "$(dirname "$file")" "$@"
  test -s "$file"
}
export FILM_WIDTH=3840
capture basis square "$out/masters/column-basis-3d-square-3840w.mp4"
capture shadow square "$out/masters/shadow-square-3840w.mp4"
unset FILM_WIDTH
capture circle square "$build/circle-square.mp4" --quality hd
capture demo square "$build/a-plane-in-3d-square-2160p.mp4"
bash recording/social.sh
for fmt in desktop phone; do
  capture basis "$fmt" "$build/column-basis-3d-$fmt-2160p.mp4"
  for key in circle shadow kernel; do capture "$key" "$fmt" "$build/$key-$fmt-2160p.mp4"; done
done
capture demo desktop "$build/a-plane-in-3d-desktop-2160p.mp4"
for key in tilt dots shear cancel line; do capture "$key" desktop "$build/$key-desktop-2160p.mp4"; done
python3 recording/score.py
python3 recording/edit.py film
python3 recording/edit.py join
python3 recording/edit.py shorts
ffmpeg -y -v error -ss 5.38 -i "$build/column-basis-3d-desktop-2160p.mp4" -vf "scale=1920:1080,drawtext=fontfile='/System/Library/Fonts/Supplemental/Georgia.ttf':text='Where can':x=85:y=320:fontcolor=0xF5F7FF:fontsize=99,drawtext=fontfile='/System/Library/Fonts/Supplemental/Georgia Italic.ttf':text='Ax go?':x=85:y=450:fontcolor=0xB1C6FF:fontsize=155" -frames:v 1 "$out/YouTube/Thumbnail.png"
verify
