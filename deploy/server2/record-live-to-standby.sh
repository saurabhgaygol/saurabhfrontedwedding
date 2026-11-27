#!/usr/bin/env bash
# Keeps the standby recordings of one wedding: every live is saved, and guests watch a random one while no live runs.
#
#   record-live-to-standby.sh <wedding-slug> [playlist-url-or-path]
#
# Runs all the time (systemd service) next to the live chunks. It waits for a live to start, records it (no re-encoding),
# and when the live stops it stays as  $STANDBY_DIR/<slug>/live-<time>.mp4  and list.json is rewritten.
# Nothing is ever deleted: every recording stays in the folder and joins the random standby pool.
set -u
SLUG="${1:?wedding slug}"
[[ "$SLUG" =~ ^[a-z0-9-]{1,60}$ ]] || { echo "Bad slug: a-z 0-9 and dashes only"; exit 1; }
IDX="${STANDBY_QUALITY_INDEX:-2}"                       # 0=1080p 1=720p 2=480p 3=360p  (480p is light for many guests)
SRC="${2:-/dev/shm/swm/live/$SLUG/q$IDX.m3u8}"          # a URL also works (e.g. the GPU's playlist)
BASE="${STANDBY_DIR:-/data/swm/standby}"
DIR="$BASE/$SLUG"
mkdir -p "$DIR"

fetch() { if [[ "$SRC" =~ ^https?:// ]]; then curl -fsS --max-time 8 "$SRC"; else cat "$SRC" 2>/dev/null; fi; }
seq_now() { fetch | sed -n 's/^#EXT-X-MEDIA-SEQUENCE:\([0-9]*\).*/\1/p' | head -n1; }

write_list() {
  local tmp="$DIR/.list.tmp" f first=1
  { printf '['; for f in $(find "$DIR" -maxdepth 1 -name "live-*.mp4" -size +1k | sort); do
      [[ $first -eq 1 ]] || printf ','; first=0; printf '"%s"' "$(basename "$f")"; done; printf ']'; } > "$tmp"
  mv -f "$tmp" "$DIR/list.json"
}

write_list
while true; do
  # wait until a live is really running: the chunk number must move between two checks
  a="$(seq_now)"; sleep 8; b="$(seq_now)"
  if [[ -z "$a" || -z "$b" || "$a" == "$b" ]]; then sleep 5; continue; fi

  stamp="$(date +%Y%m%d-%H%M%S)"; out="$DIR/live-$stamp.mp4"
  echo "[$(date +%T)] live started -> recording $out"
  # the recording is written straight to its final name and never touched again (no re-encode, no remux, no delete)
  ffmpeg -nostdin -hide_banner -loglevel error -i "$SRC" -c copy -bsf:a aac_adtstoasc -movflags +frag_keyframe+empty_moov+default_base_moof "$out" &
  FF=$!
  last=0; still=0
  while kill -0 "$FF" 2>/dev/null; do          # the live stopped when the file stops growing for ~40 s
    sleep 10; size="$(stat -c %s "$out" 2>/dev/null || echo 0)"
    if [[ "$size" -le "$last" ]]; then still=$((still + 1)); else still=0; fi
    last="$size"
    [[ $still -ge 4 ]] && { kill "$FF" 2>/dev/null; break; }
  done
  wait "$FF" 2>/dev/null
  echo "[$(date +%T)] saved $out ($(stat -c %s "$out" 2>/dev/null || echo 0) bytes)"
  write_list
  sleep 20
done