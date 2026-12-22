#!/usr/bin/env bash
# tools/films/render.sh name ... : renders films in both languages, a few at a time, and packs them into public/films
cd "$(dirname "$0")" || exit 1
PY=../../.venv/Scripts/python
one() {
  name=$1; lang=$2; out=../../.cache/films/$name-$lang
  FILM_LANG=$lang $PY -m manim render --media_dir "$out" -v ERROR --progress_bar none "$name.py" >"$out.log" 2>&1 || { echo "FAILED $name $lang"; tail -12 "$out.log"; return; }
  mp4=$(find "$out/videos" -name "*.mp4" -not -path "*partial*" | head -1)
  ffmpeg -v error -y -i "$mp4" -an -c:v libx264 -preset slow -crf 27 -pix_fmt yuv420p -movflags +faststart "../../public/films/$name-$lang.mp4"
  len=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$mp4")
  ffmpeg -v error -y -sseof -0.4 -i "$mp4" -frames:v 1 -c:v libwebp -quality 78 "../../public/films/$name-$lang.webp"
  echo "$name $lang ${len%.*} s $(stat -c %s "../../public/films/$name-$lang.mp4") bytes"
}
export -f one; export PY
for n in "$@"; do echo "$n tr"; echo "$n en"; done | xargs -P 4 -L 1 bash -c 'one $0 $1'
