# Hoki-Toky — Global Walkie Talkie

Android app (`app/`) + Node/Express backend (`backend/`). The app talks to the
Render backend at `https://hokytoky-api.onrender.com` — no server address to type in the app.

## Deploy the backend (Render Blueprint, free tier, no keys needed)

1. Push this repo to GitHub (`main`).
2. On Render: **New + → Blueprint → pick this repo**.
   - No LiveKit keys are required at deploy time. `render.yaml` leaves
     `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` empty (optional).
   - `JWT_SECRET` is auto-generated, `LIVEKIT_PUBLIC_URL` is pre-filled.
3. Wait for the deploy to be healthy: `GET /health` should return
   `{"status":"ok","postgres":"connected","storage":"embedded","livekitConfigured":false}`.

Without LiveKit keys, register / login / friends / groups work; only voice-token
minting (`POST /api/v1/channels/:channelId/token`) returns `503` with a clear message.
Add keys later in Render → `hokytoky-api` → Environment (LiveKit Cloud → Settings → Keys).

## Free-tier limits (no DATABASE_URL)

- No `DATABASE_URL` = embedded PGlite database. Zero config.
- **Accounts/data may be wiped when Render restarts or spins the service down.**
- To keep accounts permanently, set `DATABASE_URL` to a free Neon/Supabase Postgres URL.

## Android

- Server URL lives in one place:
  `app/src/main/java/com/my/hokytoky/data/network/ServerDirectory.kt`
  (`PRIMARY_URL = "https://hokytoky-api.onrender.com"`).
- Build: `./gradlew assembleDebug`.

## Backend local check (no LiveKit, no DATABASE_URL)

```bash
cd backend
npm install
npm run build
PORT=8080 node dist/index.js &
curl http://localhost:8080/health
curl -X POST http://localhost:8080/api/v1/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"username":"testuser","password":"testpass123","nickname":"Test"}'
curl -X POST http://localhost:8080/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"testuser","password":"testpass123"}'
```
