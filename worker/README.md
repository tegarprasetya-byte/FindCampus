# FindCampus Cloudflare Worker (staging)

This is an isolated Workers compatibility entrypoint. It does not replace the existing
Express/PostgreSQL backend and must not be pointed at production traffic yet.

## Current scope

- Worker-native HTTP routing and CORS/security headers.
- `GET /healthz` for runtime liveness.
- `GET /api/healthz` for a PostgreSQL connectivity check through Hyperdrive.
- No legacy API controllers are mounted yet.

## Required setup

1. Create a Cloudflare Hyperdrive configuration for the existing Supabase PostgreSQL database.
2. Add its ID to `env.staging.hyperdrive` in `wrangler.toml`.
3. Configure secrets and variables with Wrangler secrets / the Cloudflare dashboard.
4. Run `npm install`, `npm test`, then `npm run dev`.
5. Deploy only to the staging Worker and verify `/api/healthz`.

Never place database credentials, service-role keys, JWT secrets, or SMTP credentials in this
repository. Do not read or commit any `.env` file.

## Migration status

The Express controllers, Socket.IO chat, Multer uploads, mail delivery, and scheduled jobs
still require Workers-compatible adapters. The existing Express backend remains the rollback
path until all API contracts and feature tests pass.
