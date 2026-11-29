#!/usr/bin/env bash
# Turns one original video into an adaptive HLS ladder (chunks) for Server 3 (the video server).
# Usage: ./create-hls.sh /data/swm/videos/original.mp4 /data/swm/hls/<video-id>
# Output: <out>/master.m3u8 plus one folder of 4-second chunks per quality.
# Qualities above the source resolution are skipped, so a 1080p original never gets a fake 4K.
set -euo pipefail

IN="${1:?input video}"; OUT="${2:?output folder}"
SEG="${SEGMENT_SECONDS:-4}"
mkdir -p "$OUT"

SRC_H=$(ffprobe -v error -select_streams v:0 -show_entries stream=height -of csv=p=0 "$IN")
HAS_AUDIO=$(ffprobe -v error -select_streams a -show_entries stream=index -of csv=p=0 "$IN" | head -n1)

# height:video bitrate:audio bitrate
LADDER=("2160:14000k:192k" "1440:8000k:192k" "1080:5000k:128k" "720:2800k:128k" "480:1400k:96k" "360:800k:96k")
ENC=${VIDEO_ENCODER:-libx264}   # use h264_nvenc on the GPU server for faster encodes

args=(); maps=(); vsm=(); n=0
for r in "${LADDER[@]}"; do
  IFS=: read -r h vb ab <<<"$r"
  [ "$h" -gt "$SRC_H" ] && continue
  args+=(-map 0:v:0 -c:v:$n "$ENC" -b:v:$n "$vb" -maxrate:v:$n "$vb" -bufsize:v:$n "$(( ${vb%k} * 2 ))k" -filter:v:$n "scale=-2:$h" -g:v:$n $((SEG*25)) -keyint_min:v:$n $((SEG*25)) -sc_threshold:v:$n 0)
  if [ -n "$HAS_AUDIO" ]; then args+=(-map 0:a:0 -c:a:$n aac -b:a:$n "$ab"); vsm+=("v:$n,a:$n"); else vsm+=("v:$n"); fi
  n=$((n+1))
done
[ "$n" -gt 0 ] || { echo "No quality fits this source"; exit 1; }

ffmpeg -y -i "$IN" "${args[@]}" -f hls -hls_time "$SEG" -hls_playlist_type vod \
  -hls_flags independent_segments -hls_segment_filename "$OUT/q%v_%04d.ts" \
  -master_pl_name master.m3u8 -var_stream_map "${vsm[*]}" "$OUT/q%v.m3u8"

echo "Done: $OUT/master.m3u8  ($n qualities, ${SEG}s chunks)"