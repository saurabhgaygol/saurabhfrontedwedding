#!/usr/bin/env bash
# SERVER 3 — pulls the live chunks of ONE wedding from the GPU server into RAM, once, for all guests.
#
#   live-pull.sh <wedding-slug>
#
# Runs all the time (systemd: swm-live@<slug>). Guests read the chunks from Server 3's RAM (/dev/shm/swm/live/<slug>/),
# so the GPU server sees only this one reader, however many guests watch.
# Files written: master.m3u8 and admin.m3u8 (all qualities), q0..q3.m3u8 and the chunks.
# guest.m3u8 (the qualities guests may use right now) is written by live-load-monitor.sh.
set -u
SLUG="${1:?wedding slug}"
[[ "$SLUG" =~ ^[a-z0-9-]{1,60}$ ]] || { echo "Bad slug: a-z 0-9 and dashes only"; exit 1; }
ORIGIN="${LIVE_ORIGIN_URL:-http://10.8.0.4:8080}"
OUT="${LIVE_PATH:-/dev/shm/swm/live}/$SLUG"
mkdir -p "$OUT"

get() { curl -fsS --max-time 4 "$ORIGIN/$SLUG/$1"; }

# write a playlist only after all its chunks are here, and never half-written
put() { local tmp="$OUT/.$1.tmp"; printf '%s\n' "$2" > "$tmp" && mv -f "$tmp" "$OUT/$1"; }

last_clean=0
while true; do
  master="$(get master.m3u8 2>/dev/null)" || { sleep 2; continue; }
  [[ "$master" == "#EXTM3U"* ]] || { sleep 2; continue; }

  while read -r uri; do
    [[ -z "$uri" || "$uri" == \#* ]] && continue
    pl="$(get "$uri" 2>/dev/null)" || continue
    [[ "$pl" == "#EXTM3U"* ]] || continue
    ok=1
    while read -r seg; do
      [[ -z "$seg" || "$seg" == \#* ]] && continue
      [[ -f "$OUT/$seg" ]] && continue
      if curl -fsS --max-time 8 -o "$OUT/$seg.part" "$ORIGIN/$SLUG/$seg"; then mv -f "$OUT/$seg.part" "$OUT/$seg"; else ok=0; rm -f "$OUT/$seg.part"; fi
    done <<< "$pl"
    [[ $ok -eq 1 ]] && put "$uri" "$pl"
  done <<< "$master"

  put master.m3u8 "$master"
  put admin.m3u8 "$master"

  # remove old chunks (the playlists only keep the last ~16 seconds)
  now=$(date +%s)
  if (( now - last_clean >= 60 )); then
    find "$OUT" -maxdepth 1 -name 'q*_*.ts' -mmin +3 -delete 2>/dev/null
    last_clean=$now
  fi
  sleep 1
done