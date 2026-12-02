# FindCampus Cloudflare Worker (staging)

Worker-native API for the isolated staging deployment. It uses Supabase Data API (PostgREST) with the encrypted `SUPABASE_SERVICE_ROLE_KEY` Worker secret. No direct PostgreSQL TCP connection or Hyperdrive is required.

## Implemented endpoints

- `GET /healthz` — Worker liveness.
- `GET /api/healthz` and `GET /api/supabase-check` — checks access to all nine application tables.
- `GET /api/master/kategori` — category master data.
- `GET /api/master/lokasi` — location master data.
- `GET /api/laporan` — public report listing with keyword, type, category, location, page, and limit filters.
- `GET /api/statistik` — public dashboard counts.

The current staging Worker is deployed separately from Pages. The default CORS origin is `https://findcampus.pages.dev`; set `FRONTEND_URLS` to a comma-separated exact-origin allowlist when configuring another frontend domain.

## Local development

1. Install dependencies with `npm install`.
2. Configure `SUPABASE_SERVICE_ROLE_KEY` using Wrangler secrets (never put it in source control).
3. Set `FRONTEND_URLS` as a Wrangler variable.
4. Run `npm run dev`.

## Remaining migration work

Authentication (password hashing, OTP, JWT), report writes, claims, notifications, profile/admin operations, private file authorization, chat/realtime, email delivery, and scheduled jobs still need Workers-compatible implementations and tests. The existing Express/PostgreSQL backend remains the rollback path until those API contracts and feature tests pass.

Never read or commit any `.env` file. Do not migrate old media files as part of this work. Do not point production Pages traffic at this Worker until all feature tests pass.
