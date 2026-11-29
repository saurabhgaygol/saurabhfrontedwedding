#!/usr/bin/env bash
# SERVER 3 — decides the best quality guests may use right now, from the number of viewers and the real traffic.
#
#   live-load-monitor.sh
#
# Runs all the time (systemd: swm-live-monitor). Every 5 seconds it
#  1. counts live viewers from nginx's viewer log (each viewer asks for a playlist every chunk),
#  2. picks the best quality that fits UPLINK_MBPS x SAFETY_PERCENT, never above GUEST_MAX_HEIGHT,
#  3. goes one step lower when the real traffic is above OVERLOAD_PERCENT of UPLINK_MBPS,
#  4. writes $LIVE_PATH/tier.json  {"maxHeight":720,"full":false,"viewers":900}  (the guest page reads it),
#  5. writes guest.m3u8 for each live (master playlist with only the allowed qualities). admin.m3u8 is never limited.
# Quality goes DOWN at once, but UP only after 30 seconds of room, so it does not jump up and down.
# "full": true when even the lowest quality does not fit (or viewers > MAX_GUESTS_WAIT): extra guests get the ready videos from Server 1.
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=live-ladder.sh
source "$HERE/live-ladder.sh"

LIVE_PATH="${LIVE_PATH:-/dev/shm/swm/live}"
LOG="${VIEWER_LOG:-/var/log/nginx/swm_live_viewers.log}"
UPLINK="${UPLINK_MBPS:-1500}"
SAFETY="${SAFETY_PERCENT:-80}"
OVERLOAD="${OVERLOAD_PERCENT:-90}"
MAXWAIT="${MAX_GUESTS_WAIT:-2400}"
GUESTMAX="${GUEST_MAX_HEIGHT:-1080}"
STEP_SEC="${MONITOR_INTERVAL:-5}"
WINDOW="${VIEWER_WINDOW:-15}"
UPHOLD=$(( 30 / STEP_SEC ))

IFACE="${NET_IFACE:-$(ip route get 1.1.1.1 2>/dev/null | sed -n 's/.* dev \([^ ]*\).*/\1/p' | head -n1)}"
txbytes() { cat "/sys/class/net/$IFACE/statistics/tx_bytes" 2>/dev/null || echo 0; }

# ladder -> arrays (best first)
H=(); KB=()
for r in "${LADDER[@]}"; do IFS=: read -r h vb ab <<<"$r"; H+=("$h"); KB+=($(( ${vb%k} + ${ab%k} ))); done
LAST=$(( ${#H[@]} - 1 ))

mkdir -p "$LIVE_PATH"
budget=$(( UPLINK * 1000 * SAFETY / 100 ))      # kbit/s that guests may use
cur=0; better=0; penalty=0
prev_tx=$(txbytes); prev_t=$(date +%s)

while true; do
  sleep "$STEP_SEC"
  since=$(( $(date +%s) - WINDOW ))
  # a viewer = one IP + browser (many guests can share the venue's IP)
  viewers=$(tail -n 30000 "$LOG" 2>/dev/null | awk -v s="$since" '$1>=s{k=$2; for(i=3;i<=NF;i++) k=k" "$i; seen[k]=1} END{print length(seen)+0}')

  # best quality that fits the budget and the picture-height limit
  want=$LAST
  for i in "${!H[@]}"; do
    (( H[i] > GUESTMAX )) && continue
    if (( viewers * KB[i] <= budget )); then want=$i; break; fi
  done
  # if every quality is above GUESTMAX (bad ladder), fall back to the lowest
  # real traffic too high -> one step lower, and stay lower for ~1 minute
  now=$(date +%s); tx=$(txbytes)
  if (( now > prev_t )); then
    mbps=$(( (tx - prev_tx) * 8 / (now - prev_t) / 1000000 ))
    if (( mbps * 100 > UPLINK * OVERLOAD )); then penalty=12; fi
  fi
  prev_tx=$tx; prev_t=$now
  if (( penalty > 0 )); then (( want < LAST )) && want=$(( want + 1 )); penalty=$(( penalty - 1 )); fi

  # down at once, up only after UPHOLD quiet rounds
  if (( want > cur )); then cur=$want; better=0
  elif (( want < cur )); then better=$(( better + 1 )); if (( better >= UPHOLD )); then cur=$(( cur - 1 )); better=0; fi
  else better=0; fi

  full=false
  (( viewers > MAXWAIT || viewers * KB[LAST] > budget )) && full=true

  tmp="$LIVE_PATH/.tier.tmp"
  printf '{"maxHeight":%s,"full":%s,"viewers":%s}\n' "${H[cur]}" "$full" "$viewers" > "$tmp" && mv -f "$tmp" "$LIVE_PATH/tier.json"

  # guest.m3u8 = master playlist without the qualities above maxHeight
  for d in "$LIVE_PATH"/*/; do
    [[ -f "$d/master.m3u8" ]] || continue
    awk -v max="${H[cur]}" '
      /^#EXT-X-STREAM-INF/ { keep=1; h=0; if (match($0,/RESOLUTION=[0-9]+x[0-9]+/)) { split(substr($0,RSTART+11,RLENGTH-11),a,"x"); h=a[2]+0 } if (h>max) keep=0; if (keep) print; next }
      /^#/ { print; next }
      NF { if (keep) print; keep=1; next }
    ' "$d/master.m3u8" > "$d/.guest.tmp" && [[ -s "$d/.guest.tmp" ]] && mv -f "$d/.guest.tmp" "$d/guest.m3u8"
  done
done