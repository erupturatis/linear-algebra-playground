#!/bin/bash
# Run from the playground root after capture. The X exports are silent.
set -euo pipefail
out=media/launch
build="$out/build"
require_clip(){ [ -s "$1" ] || { echo "Missing render $1" >&2; exit 1; }; }
xcut(){
 require_clip "$out/masters/$1-square-3840w.mp4"
 ffmpeg -y -nostdin -loglevel error -i "$out/masters/$1-square-3840w.mp4" -an -vf 'fps=30,scale=1080:1080:flags=lanczos' -colorspace bt709 -color_trc bt709 -color_primaries bt709 -c:v libx264 -preset fast -crf 14 -maxrate 19M -bufsize 30M -threads 4 -movflags +faststart "$out/X/$2.mp4"
}
xcut column-basis-3d 01-two-columns
xcut shadow 02-one-shadow
require_clip "$build/circle-square.mp4"
ffmpeg -y -nostdin -v error -i "$out/X/01-two-columns.mp4" -i "$build/circle-square.mp4" -i "$out/X/02-one-shadow.mp4" -i "$build/a-plane-in-3d-square-2160p.mp4" -filter_complex '
[0:v]trim=start=2.2:end=7.15,setpts=PTS-STARTPTS[a];
[1:v]trim=end=9,setpts=PTS-STARTPTS,fps=30[b];
[2:v]trim=start=2.1:end=5.1,setpts=PTS-STARTPTS[c];
[3:v]trim=start=0.2:end=11.8,setpts=PTS-STARTPTS,fps=30,scale=1080:1080:flags=lanczos[d];
[a][c][b][d]concat=n=4:v=1:a=0[v]' -map '[v]' -an -r 30 -c:v libx264 -crf 14 -maxrate 19M -bufsize 30M -threads 4 -pix_fmt yuv420p -colorspace bt709 -color_trc bt709 -color_primaries bt709 -movflags +faststart "$out/X/03-playground.mp4"
