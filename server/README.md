# MatchDrawer API

NestJS + Drizzle + PostgreSQL sync API for MatchDrawer. Auth is Google Identity
Services (GIS) with opaque bearer sessions; sharing stores encrypted blobs only.

## Endpoints

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/api/v1/health` | public | Health/DB check |
| POST | `/api/v1/auth/google` | public | Verify a GIS credential, return a session |
| GET | `/api/v1/auth/me` | bearer | Current user |
| POST | `/api/v1/auth/logout` | bearer | Revoke the current session |
| POST | `/api/v1/sync/push` | bearer | Push tabs/deletes/workspace |
| GET | `/api/v1/sync/pull?since=` | bearer | Pull changes since a server timestamp |

Bodies can be large because scenes contain base64 images; the API accepts up to
50 MB and nginx is configured for 60 MB.

## Local development

```bash
cd server
cp .env.example .env
# fill DATABASE_URL, GOOGLE_CLIENT_ID, ALLOWED_EMAILS

# create the role/database (needs sudo access to postgres)
bash scripts/setup-db.sh

pnpm install
pnpm db:migrate
pnpm start:dev
```

If pnpm reports ignored build scripts, run:

```bash
pnpm approve-builds --all --yes
pnpm install
```

Health check: `curl http://127.0.0.1:3002/api/v1/health`

## Google Identity Services

1. Create an OAuth 2.0 Client ID (Web application) in Google Cloud Console.
2. Authorized JavaScript origins:
   - `https://app.example.com`
   - `http://localhost:5173`
   - `http://localhost:4173`
3. Keep the app in Testing and add your Google account as a test user.
4. Put the client ID in `GOOGLE_CLIENT_ID` and allow your email in
   `ALLOWED_EMAILS` (comma-separated if you ever add more).

No client secret or redirect URI is needed for the GIS flow.

## Deploy on your VPS

Assumptions: Postgres, nginx and pm2 are already installed; Node 22 is
available.

```bash
# DNS: api.example.com -> this server (A record)
# Ports 80/443 open.

cd /opt
sudo git clone <repo> your-app   # or pull an existing checkout
cd your-app/server

cp .env.example .env.production
# edit .env.production:
#   APP_ENV=production
#   APP_PORT=3002
#   DATABASE_URL=postgres://...
#   GOOGLE_CLIENT_ID=...
#   ALLOWED_EMAILS=you@gmail.com
#   FRONTEND_URL=https://app.example.com
#   SESSION_DAYS=30
#   LOG_LEVEL=info

bash scripts/setup-db.sh   # prints DATABASE_URL; paste it into .env.production
pnpm install
pnpm db:migrate
pnpm build

pm2 start ecosystem.config.cjs
pm2 save
pm2 startup                # follow the printed command once
```

nginx:

```bash
sudo cp deploy/nginx.conf /etc/nginx/sites-available/matchdrawer-api
sudo ln -s /etc/nginx/sites-available/matchdrawer-api /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d api.example.com
```

Verify:

```bash
curl https://api.example.com/api/v1/health
pm2 logs matchdrawer-api
```

### Updates

```bash
cd /opt/your-app
git pull
cd server
pnpm install
pnpm db:migrate
pnpm build
pm2 reload matchdrawer-api
```

## Vercel

- Keep the Vercel project rooted at the repo root and building the frontend only.
- `.vercelignore` excludes `server/` and `e2e/`.
- Set `VITE_GOOGLE_CLIENT_ID=...` in Vercel.
- Leave `VITE_API_BASE_URL` unset (or set it to `/api/v1`) so the bundle stays
  same-origin.
- Route `/api/*` to the API with a reverse proxy such as
  [deploy/cloudflare](../deploy/cloudflare/README.md). The upstream hostname
  belongs in the proxy configuration, not in the frontend build.
- The `/share/:path*` rewrite in `vercel.json` serves the share viewer.

## Notes

- `.env` and `.env.production` are gitignored; never commit them.
- Sessions are opaque 32-byte tokens; only SHA-256 hashes are stored.
- Login is limited to `ALLOWED_EMAILS`.
- No scheduled DB backups are configured. Manual backup:
  `pg_dump "$DATABASE_URL" > matchdrawer-$(date +%F).sql`
- `client_max_body_size 60m` is intentional; lower it only if you stop storing
  images in scenes.
