#!/usr/bin/env bash
# GPU SERVER — turns one live (from OBS) into every quality, as 2-second chunks in RAM.
#
#   create-live-hls.sh <wedding-slug>
#
# mediamtx starts this by itself when OBS goes live (see mediamtx.yml). Server 3 then pulls the chunks.
# Output: $LIVE_PATH/<slug>/master.m3u8, q0.m3u8 (1080p) ... q3.m3u8 (360p) and the chunks.
# The qualities come from live-ladder.sh (keep the same copy on Server 3). Use the GPU: VIDEO_ENCODER=h264_nvenc (default).
set -euo pipefail
SLUG="${1:?wedding slug}"
[[ "$SLUG" =~ ^[a-z0-9-]{1,60}$ ]] || { echo "Bad slug: a-z 0-9 and dashes only"; exit 1; }

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=live-ladder.sh
source "$HERE/live-ladder.sh"

LIVE_PATH="${LIVE_PATH:-/dev/shm/swm/live}"
SEG="${LIVE_SEGMENT_SECONDS:-2}"            # shorter chunk = lower delay
LIST="${LIVE_LIST_SIZE:-8}"                  # chunks kept in each playlist
FPS="${LIVE_FPS:-25}"
ENC="${VIDEO_ENCODER:-h264_nvenc}"           # libx264 also works (for a test without a GPU)
IN="${LIVE_INPUT:-rtmp://127.0.0.1:${LIVE_INGEST_PORT:-1935}/$SLUG}"
OUT="$LIVE_PATH/$SLUG"
RUN="$(date +%H%M%S)"                        # makes chunk names unique, so Server 3 never mixes two lives

rm -rf "$OUT"; mkdir -p "$OUT"

GOP=$((SEG * FPS))
args=(); vsm=(); n=0
for r in "${LADDER[@]}"; do
  IFS=: read -r h vb ab <<<"$r"
  buf="$(( ${vb%k} * 2 ))k"
  args+=(-map 0:v:0 -c:v:$n "$ENC" -b:v:$n "$vb" -maxrate:v:$n "$vb" -bufsize:v:$n "$buf"
         -filter:v:$n "fps=$FPS,scale=-2:$h" -g:v:$n "$GOP" -keyint_min:v:$n "$GOP")
  args+=(-map 0:a:0 -c:a:$n aac -b:a:$n "$ab" -ar:a:$n 48000 -ac:a:$n 2)
  vsm+=("v:$n,a:$n")
  n=$((n + 1))
done

if [[ "$ENC" == *nvenc* ]]; then
  args+=(-preset p4 -rc cbr -profile:v high -forced-idr 1)
else
  args+=(-preset veryfast -profile:v high -sc_threshold 0)
fi

echo "[$(date +%T)] live '$SLUG' started: $n qualities, ${SEG}s chunks, encoder $ENC"
exec ffmpeg -nostdin -hide_banner -loglevel warning -i "$IN" "${args[@]}" \
  -f hls -hls_time "$SEG" -hls_list_size "$LIST" \
  -hls_flags delete_segments+independent_segments \
  -hls_segment_filename "$OUT/q%v_${RUN}_%05d.ts" \
  -master_pl_name master.m3u8 -var_stream_map "${vsm[*]}" "$OUT/q%v.m3u8"