# WA: free WhatsApp link + form

Share one link. Visitors answer your questions, then WhatsApp opens with their message typed. They tap Send.
Runs on the Cloudflare free plan (Worker + static assets + D1). No build step.

## Run it locally
```bash
npm install
cp .dev.vars.example .dev.vars        # DEV_LOGIN=1 gives you a local sign-in button
npm run db:local                      # apply migrations to the local D1
npm run dev                           # http://localhost:8787
npm test                              # API tests (needs `npm run dev` running)
```
Open `/` for the landing page and instant-link maker, `/app/` for the dashboard.

## Deploy
```bash
npx wrangler login
npx wrangler d1 create wa-link            # paste the database_id into wrangler.toml
npm run db:remote
npx wrangler secret put SESSION_SECRET        # any long random string
npx wrangler secret put GOOGLE_CLIENT_ID      # Google Cloud > OAuth client (Web)
npx wrangler secret put GOOGLE_CLIENT_SECRET  # redirect URI: https://YOUR-DOMAIN/auth/callback
npm run deploy
```
Never set `DEV_LOGIN` in production (the endpoint also refuses non-localhost hosts).

## How it fits together
- `public/`: static front end (free, unlimited). `/` landing + generator, `/i/` instant links (settings live in the URL fragment, no server), `/app/` dashboard.
- `src/index.ts`: Worker. Serves `/:slug` pages, `/api/*`, Google sign-in, nightly cleanup (cron).
- `migrations/`: D1 schema. Counts are one upserted row per link, day, source and kind. Page views are sampled 1 in 10.
- Shared logic (number rules, message builder, safety checks) is in `public/assets/common.js` and imported by the Worker too, so client and server cannot disagree.

## Safety rules built in
Blocked question labels (password, PIN, OTP, BVN, NIN, card, CVV), reserved link names, 8-question limit, per-IP rate limits, report button, owner can switch a link off, CSV export neutralises spreadsheet formulas, strict CSP on public pages. Saved answers are off by default and deleted after 90 days.

## Free-plan limits (checked Dec 2026, re-check before launch)
Workers 100k requests/day; D1 5M reads and 100k writes/day, 5 GB. One visit is about 2 Worker requests, so roughly 50k visits a day. Instant links cost nothing after the page loads.

## Before you launch
- "WA" is a placeholder name. Check the domain and trademark, then search-and-replace it.
- Add a privacy page and a short terms page. This is not legal advice.
- `public/assets/qrcode.js` is MIT licensed (Kazuhiko Arase). Keep its header.
- Add Cloudflare Turnstile to `/api/click` if you see abuse. The in-memory rate limit is per instance.
