# Saurabh Wedding Media - Frontend deployment

Nothing here deploys itself. You run each step after approving it.

## What is in this package
| Path | Purpose |
|---|---|
| `src/`, `public/`, config files | Angular source (edit and rebuild when needed) |
| `frontend-build/` | Ready-to-upload production build |
| `deploy/nginx/saurabhweddingmedia.conf` | Nginx site config for Server 1 |
| `deploy/deploy-server1.sh` | Publishes a build with instant rollback |

## Server 1 (app server: Nginx now; backend, MySQL, Redis, Kafka later)
1. Install Nginx: `sudo apt install nginx`
2. Copy `deploy/nginx/saurabhweddingmedia.conf` to `/etc/nginx/sites-available/`, replace `YOUR_DOMAIN`, then
   `sudo ln -s /etc/nginx/sites-available/saurabhweddingmedia.conf /etc/nginx/sites-enabled/`
3. Upload `frontend-build/` and `deploy/deploy-server1.sh` to the server, then run `./deploy-server1.sh ./frontend-build`
4. Put the domain behind Cloudflare (SSL mode Full strict). Camera on the guest page needs HTTPS.
5. Backend later: uncomment the `/api/` block in the Nginx file.

## Server 2 (GPU / AI worker)
No frontend files go on Server 2. The Video Studio is shown as "not connected" until the
GPU worker exists, and the backend will talk to it later. Nothing to install yet.

## Public vs private
Public without login: `/w/<slug>` and `/w/<slug>/gallery` only. Everything else needs login.
The login is a preview (mock) until the backend exists: real protection comes from the server.

## Before real use
- Put `live.mp4` in `guest-gallery/` for the live stream card.
- Face matching: set `vectorEndpoint` / `apiEndpoint` in `guest-gallery/index.html` (backend phase).
- Face models (`det_500m.onnx`, `w600k_mbf.onnx`) go in `guest-gallery/models/`.

## Rebuild from source
`npm install` then `npx ng build` (output: `dist/frontend/browser`).

## Server details (.env files)
Server addresses, ports and keys live in `.env` files, not in the app UI:
- `deploy/env/server1.env.example` → copy to `.env` on Server 1
- `deploy/env/server2.env.example` → copy to `.env` on Server 2
Replace every `CHANGE_ME`. Use the same `SERVER2_API_KEY` and `GPU_WORKER_API_KEY` on both servers.
Real `.env` files are git-ignored and must never be shared or committed.
