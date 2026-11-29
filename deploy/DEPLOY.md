# Saurabh Wedding Media - deployment (3 servers + 1 GPU server)

Nothing here deploys itself. You run each step after approving it.
The backend (Spring Boot, MySQL, Redis, Kafka) is not built yet; what is below is the frontend, the live video and the server layout.

## The 4 machines
| Machine | Job | .env example |
|---|---|---|
| **Server 1** | App: Angular site + Nginx now, Spring Boot / MySQL / Redis / Kafka later. Original photos. The 10 "overflow" videos shown when live is full. | `env/server1.env.example` |
| **Server 2** | Thumbnails and previews. Backup copy of every photo. One backup copy of every final video from the GPU. Serves the photos if Server 1 is down. | `env/server2.env.example` |
| **Server 3** | All videos (admin uploads and GPU films). Live for guests: pulls chunks from the GPU, keeps them in RAM, sends them out. Saves every live as a recording. | `env/server3.env.example` |
| **GPU server** (RTX 5090) | Takes the live feed from OBS and makes all qualities. Makes the AI films and reels. Guests never connect to it. | `env/gpu.env.example` |

Guests only talk to Server 1 (site, photos, overflow videos) and Server 3 (live and videos).

## What is in this repo
| Path | Purpose |
|---|---|
| `src/`, `public/`, config files | Angular source |
| `deploy/nginx/saurabhweddingmedia.conf` | Nginx site for **Server 1** (also serves `/overflow/`) |
| `deploy/deploy-server1.sh` | Publishes a build on Server 1 with instant rollback |
| `deploy/server2/nginx-server2-video.conf` | Nginx site for **Server 3** (live chunks, `tier.json`, recordings). The folder name `server2` is old; this file is for Server 3. |
| `deploy/server2/record-live-to-standby.sh` | Runs on **Server 3**: saves every finished live as a recording |
| `deploy/server3/swm-record@.service` | Runs on **Server 3**: keeps `record-live-to-standby.sh` running for a wedding (systemd), restarts it if it stops |
| `deploy/server2/create-hls.sh` | Makes an adaptive HLS ladder from one video (run on Server 3 or the GPU server) |
| `deploy/server2/live-ladder.sh` | The quality ladder (1080p to 360p), shared by the live scripts |
| `deploy/env/*.example` | Settings per machine. Copy to `.env`, fill every `CHANGE_ME` |

Not in the repo yet: the GPU side of the live (OBS to the quality ladder), the live-load monitor and the live switch (play another video during the live). They are built together with the backend.

## Server 1 (app, photos, overflow videos)
1. `sudo apt install nginx`
2. Copy `deploy/nginx/saurabhweddingmedia.conf` to `/etc/nginx/sites-available/`, replace `YOUR_DOMAIN`, then
   `sudo ln -s /etc/nginx/sites-available/saurabhweddingmedia.conf /etc/nginx/sites-enabled/`
3. Build: `npm install` then `npx ng build`. Upload the build output and `deploy/deploy-server1.sh`, then `./deploy-server1.sh ./<build folder>`
4. Overflow videos: put 10 small videos (720p, about 3-8 MB each) at
   `/var/www/saurabhweddingmedia/overflow/1.mp4` ... `10.mp4`
5. Put the domain behind Cloudflare (SSL mode Full strict). The camera on the guest page needs HTTPS.
6. Backend later: uncomment the `/api/` block in the Nginx file.

## Server 3 (videos and live)
1. `sudo apt install nginx ffmpeg`
2. Folders: `/data/swm/videos`, `/data/swm/hls`, `/data/swm/standby`. RAM cache for live: `/dev/shm/swm/live`.
3. Copy `deploy/server2/nginx-server2-video.conf` to `/etc/nginx/sites-available/`, replace `VIDEO_DOMAIN` and `YOUR_DOMAIN`, enable it, `sudo nginx -t && sudo systemctl reload nginx`. Use HTTPS (Cloudflare or certbot): the site is HTTPS, so the video address must be HTTPS too.
4. Recordings: the install steps are written at the top of `deploy/server3/swm-record@.service`. In short: copy `record-live-to-standby.sh` to `/opt/swm/`, copy the service file to `/etc/systemd/system/`, then start one per wedding:
   `sudo systemctl enable --now swm-record@<wedding-slug>`. Settings (`STANDBY_DIR`, `STANDBY_QUALITY_INDEX`) are in `env/server3.env.example`. It never deletes anything.
5. Fill `env/server3.env.example` and copy it to `.env`.

## Server 2 (thumbnails and backup)
No frontend files go here. The backend will use it later for thumbnails, photo backups (with checksum) and the backup copy of final videos. Fill `env/server2.env.example` when the backend work starts.

## GPU server
Not connected yet. The Video Studio and the Live page show "not connected" or sample data until it is. Settings are in `env/gpu.env.example`.

## Connect the frontend (src/app/core/config/app-config.ts)
| Setting | Value | When |
|---|---|---|
| `liveBaseUrl` | Server 3 live address, e.g. `https://video.yourdomain.com/live` | when Server 3 is ready |
| `overflowBaseUrl` | `https://yourdomain.com/overflow` | when the 10 videos are on Server 1 |
| `overflowCount` | `10` | with the line above |
| `liveSwitchUrl` | backend address of the live switch, e.g. `/api/live/switch` | backend phase |

Rebuild and publish after changing them. The guest page (`public/guest-gallery/index.html`) reads its live, standby and overflow addresses from `CONFIG` at the top of its script, or from `?live=`, `?standby=`, `?overflow=`, `?tier=` in the link.

## Public vs private
Public without login: `/w/<slug>` and `/w/<slug>/gallery` only. Everything else needs login.
The login is a preview (mock) until the backend exists: real protection comes from the server.

## Before real use
- Face matching: set `vectorEndpoint` / `apiEndpoint` in `guest-gallery/index.html` (backend phase).
- Face models (`det_500m.onnx`, `w600k_mbf.onnx`) go in `guest-gallery/models/`.

## Secrets
Server addresses, ports and keys live in `.env` files, not in the app. Real `.env` files are git-ignored and must never be shared or committed.