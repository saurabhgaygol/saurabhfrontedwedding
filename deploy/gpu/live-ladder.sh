#!/usr/bin/env bash
# Shared by create-live-hls.sh and live-load-monitor.sh, so the numbers never drift apart.
# Format:  height : video bitrate : audio bitrate      (best quality first)
# One viewer pulls video + audio, e.g. 1080p is about 4.4 Mbps. Change the ladder here only.
LADDER=("1080:4300k:128k" "720:1850k:128k" "480:800k:96k" "360:420k:80k")