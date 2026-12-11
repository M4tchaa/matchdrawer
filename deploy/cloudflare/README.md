# Cloudflare Worker API proxy

The frontend calls the same-origin path `/api/v1/*`. This Worker forwards
`/api/*` to the API server without exposing the API hostname in the JavaScript
bundle.

The Worker streams request and response bodies, which keeps large boards with
embedded images working (the API accepts up to 50 MB).

## Requirements

- The app domain's DNS zone is managed by Cloudflare (proxied).
- The API is reachable over HTTPS at an origin such as `https://api.example.com`.

## Deploy with the dashboard

1. Open **Workers & Pages → Create → Worker**.
2. Replace the default code with [`worker.js`](worker.js) and deploy.
3. Open **Settings → Variables and Secrets** and add a secret:
   - Name: `API_UPSTREAM`
   - Value: your API origin, for example `https://api.example.com`
4. Open **Settings → Domains & Routes → Add route** and add:
   - Route: `app.example.com/api/*`
   - Zone: the zone that contains `app.example.com` (for example `example.com`)

Only `/api/*` is routed to the Worker, so the rest of the app keeps being served
by the static host.

## Deploy with Wrangler

```bash
cd deploy/cloudflare
npx wrangler secret put API_UPSTREAM   # paste the API origin when prompted
npx wrangler deploy
```

Copy `wrangler.toml.example` to `wrangler.toml` and adjust the name, route and
zone first. `wrangler.toml` is local-only and is not committed.

## Verify

```bash
curl -i https://app.example.com/api/v1/health
```

The response should come from the API with HTTP 200. Then check that the
frontend bundle no longer contains the API hostname:

```bash
grep -R "api.example.com" dist/assets || echo "clean"
```
