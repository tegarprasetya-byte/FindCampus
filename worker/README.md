# FindCampus Cloudflare Worker (staging)

Worker-native API for the isolated staging deployment. It uses Supabase Data API (PostgREST) with encrypted Worker secrets. No Hyperdrive or direct PostgreSQL TCP connection is required.

## Implemented in staging

- Health and Supabase checks across all nine application tables.
- Login with existing bcrypt hashes, legacy plaintext hash-upgrade, HS256 JWT, `/auth/me`, and logout.
- Master category, location, and public statistics.
- Public report list/detail, report similarity recommendations, own report history, create/update/cancel, mark-lost-as-found, and two-party handoff confirmation.
- Claim creation, private evidence uploads/signed access, admin claim queue, and claim review.
- User notifications and read-state updates.
- Profile read/update, public profile, profile photo and background uploads/presets.
- Admin dashboard, pending report review, takedown, user status and identity verification, master data management, abuse reports, charts, and CSV export.
- Chat history, conversation list, image upload/delete, and REST message sending. The existing chat page was switched from Socket.IO to 4-second polling against the Worker API.

## Active lost-report editing

The owner may update a published lost report via `PUT /api/laporan/update/:id` without changing its publication status or existing photos. The update is guarded by owner, report type and current status. See the root README for demo accounts. The GitHub source includes this change; deploy the Worker before testing it live.

## Secrets and CORS

The Worker requires:
- `SUPABASE_SERVICE_ROLE_KEY` — encrypted Supabase API secret.
- `JWT_SECRET` — separate encrypted staging JWT signing secret.

The default CORS origin is `https://findcampus.pages.dev`. Set `FRONTEND_URLS` to a comma-separated exact-origin allowlist for other frontend domains. The staging Worker also explicitly permits canonical and deployment-preview subdomains of `findcampus-migration-preview.pages.dev` so new Cloudflare Pages preview URLs work without manual allowlist updates; unrelated `*.pages.dev` origins remain blocked.

## Tests

Run with `npm test` from this directory. The repository includes a dedicated GitHub Actions workflow at `.github/workflows/worker-tests.yml`. Cloudflare accepted and deployed the Worker module bundle; this validates module syntax and dependency resolution, but does not replace live endpoint tests against a browser session.

## Remaining blockers before full feature parity

- Registration and OTP verification/resend/password reset require an outbound transactional email provider. Cloudflare Email Sending is the preferred native option, but this Cloudflare account currently has no onboarded DNS zones, so there is no verified sender domain or `send_email` binding yet. No SMTP credential was read or copied from any `.env` file.
- Chat uses REST polling. Presence and typing indicators use short-lived database timestamps; messages still refresh through polling rather than instant push.
- Several multi-step writes are performed as sequential PostgREST requests rather than single PostgreSQL transactions. They need atomic RPCs before production cutover.
- Existing media files were deliberately not migrated. Old media URLs may not resolve from Supabase Storage; old file keys and references remain unchanged.
- The Pages project is still attached to a different GitHub repository, so do not point its production frontend at this staging Worker yet.

Keep the existing Express/PostgreSQL backend and MySQL database intact as rollback references. Never read or commit any `.env` file. Do not merge this branch into `main` or direct production traffic to this Worker until the remaining blockers and live tests are resolved.
