# FindCampus PostgreSQL runtime (migration branch)

This runtime is isolated on `migration/supabase-postgres`. The existing `backend/server.js` remains the MySQL entrypoint. Do not switch production traffic or merge this branch until the migration gate is approved.

## Local / Render commands

- Node.js: 20 or newer
- Install: `npm ci`
- Start the isolated PostgreSQL API: `npm run start:postgres`
- Health check: `GET /healthz`

For Render, use the repository root as the service root, `npm ci` as the build command, and `npm run start:postgres` as the start command only after the remaining migration gates pass. The existing MySQL start command remains unchanged.

## Backend environment variables

Configure these in the hosting provider's secret/environment settings. Do not commit them or paste their values into issues or chat.

Required:
- `SUPABASE_DB_URL` (or `DATABASE_URL`): PostgreSQL connection string for the FindCampus Supabase project
- `SUPABASE_URL`: project URL, for example the project's `https://<project-ref>.supabase.co` URL
- `SUPABASE_SERVICE_ROLE_KEY`: server-only Supabase service-role key; never expose it to Cloudflare Pages or browser code
- `JWT_SECRET`: generate and configure a new random secret of at least 32 characters for the isolated PostgreSQL runtime; do not rely on the legacy hard-coded fallback. Rotating this secret invalidates existing login sessions, so users will need to sign in again after cutover
- `SMTP_USER` and `SMTP_PASS` in production, for OTP delivery
- `FRONTEND_URLS`: comma-separated exact Cloudflare Pages/custom-domain origins allowed by CORS

The API accepts the explicit `Authorization: Bearer <token>` header before falling back to the HTTP-only cookie. This keeps API requests working when browsers restrict cross-site cookies and prevents an old cookie from overriding a newer bearer token. Production cookies use `SameSite=None; Secure`; credentialed CORS is restricted to the exact origins listed in `FRONTEND_URLS`. Include the production Cloudflare Pages origin and any custom frontend domain, without trailing paths. State-changing requests carrying an `Origin` header are rejected unless that origin is in the exact allowlist; cookie-authenticated POST/PUT/PATCH/DELETE requests additionally require a trusted Origin. Cookie-authenticated Socket.IO handshakes use the same allowlist. Browser clients should prefer the bearer token. The API sets baseline security headers, disables the Express fingerprint, limits HTTP request sizes/timeouts and Socket.IO payload size, throttles login/registration/OTP endpoints by client IP, and restricts JWT verification to HS256. SMTP delivery requires TLS 1.2 or newer and STARTTLS on port 587. The throttle store is in-process and resets on restart; for multiple Render instances, replace it with a shared rate-limit store before scaling horizontally.

Optional:
- `SMTP_HOST` (defaults to `smtp.gmail.com`)
- `SMTP_PORT` (defaults to `587`; port 465 enables TLS)
- `EMAIL_FROM`
- `ALLOWED_EMAIL_DOMAINS` (comma-separated additional allowed campus email domains; the built-in Unila domains remain enabled)
- `PORT` (defaults to 3000)
- `MAIL_MODE=json` for local mail-preview testing only

For Cloudflare Pages, keep the existing `frontend/` output directory and set the API origin once the Render service URL exists in `frontend/js/config.js` as `window.FINDCAMPUS_API_URL = 'https://<render-service>.onrender.com';`. Leave the value empty for same-origin local development. The chat page loads the Socket.IO client from that same configured origin. Do not put any secrets in this frontend file.\n\nThe PostgreSQL pool enforces TLS certificate verification. Use a Supabase connection string supported by the Render network (direct connection or the appropriate Supabase pooler connection string). Keep the old MySQL connection settings only for the old MySQL runtime; this new entrypoint does not load dotenv files.

## Supabase Storage

On startup the runtime ensures three buckets:
- `findcampus-public-media`: public read for report photos, profile photos, and profile backgrounds
- `findcampus-private-chat`: private chat images; access is authorized by the backend and served through short-lived signed URLs
- `findcampus-private-evidence`: private identity cards and claim evidence; downloads use short-lived signed URLs after authorization

Browser clients do not receive the service-role key and do not upload directly to Storage. Uploads pass through the Node.js backend. Do not add permissive Storage object policies.

## Current migration boundary

- The original MySQL database is not modified or deleted.
- The active MySQL `backend/server.js` is unchanged.
- The PostgreSQL runtime is a separate entrypoint and is not yet the production service.
- Existing media migration to Supabase Storage is intentionally deferred at the user's direction. Do not run `scripts/migrate-media-to-supabase.js --apply` as part of this deployment.
- Deferring media migration does not move the old image files to the new backend. Existing image URLs may not work after frontend/backend cutover unless the legacy upload directory remains available from its original host and the frontend is configured to use that host. Treat preservation of legacy media URLs as a separate compatibility requirement; do not silently remove image references or files.
- Run end-to-end tests for auth/OTP, report CRUD, claims, private evidence access, chat/socket, admin, cron, and legacy-media URL behavior before switching Render traffic.
- Do not merge into `main` until the user explicitly approves after the full verification.

## Existing media migration (deferred)

The user chose not to migrate existing media files into Supabase Storage at this stage. Keep the original files and database references untouched. The following inventory and utility notes are retained only for a possible future migration; they are not a current deployment task.

The supplied archives were checked against the live PostgreSQL filename references without opening any environment files. The `findcampus - Copy (2).zip` archive contains all 20 report photos, the referenced profile photo, the referenced private identity card for user ID 9, the private claim-evidence image, and the one referenced chat image. The identity-card filename referenced by user ID 3 (`1794309151984-174257347.jpg`) was not found in any of the four supplied ZIP archives. Two additional identity-card images in the archive are not referenced by current database rows and should not be imported automatically.

A migration utility is included at `scripts/migrate-media-to-supabase.js`. It:
- defaults to a dry run (no Storage uploads and no database updates)
- reads only the extracted `uploads/` and `private/` media directories; it never opens or parses any `.env` file
- uploads public media and private evidence to separate buckets
- updates PostgreSQL rows only when every file referenced by that row is present
- recognizes existing Storage key prefixes separately from legacy paths such as `uploads/filename.jpg`; multi-image rows are fully inventoried before any of their objects are uploaded, preventing orphan uploads when one referenced file is missing
- rolls back database changes and attempts to remove uploaded objects if the migration fails

After extracting the archive, run a dry run first:

```powershell
node scripts/migrate-media-to-supabase.js --source="D:\\path\\to\\extracted\\findcampus - Copy (2)"
```

When the dry-run report is correct and the three backend environment variables are supplied directly to the process (not loaded from a file), run the same command with `--apply`. The missing identity card for user ID 3 must be recovered separately; the script leaves that database reference unchanged rather than silently deleting it. All other currently referenced media filenames are present in the supplied archive. The script also includes chat-image migration.

## Deployment gate status (2026-12-02)

The Render workspace currently has no PostgreSQL API service. An attempt to create `findcampus-api` in the Singapore region on the selected migration branch was rejected by Render with HTTP 402 because payment information is required. No Render service was created and no deployment was started. Once billing is enabled for the Render workspace, create the service with auto-deploy disabled, then configure the secret variables above. Media migration to Supabase Storage is not a deployment prerequisite because it was explicitly deferred. Before any production cutover, verify how existing legacy image URLs will continue to resolve; if the old upload host is unavailable, report that limitation and do not claim image feature parity. Complete the remaining backend/frontend end-to-end verification before switching traffic.

## Read-only pre-deployment check

Before configuring or starting the Render service, run:

```bash
npm ci
npm test
node scripts/check-postgres-readiness.js
```

The readiness script reads only process environment variables (it never loads dotenv or opens any `.env` file), checks required production settings without printing their values, then performs read-only catalog queries for all nine application tables, RLS status, all three Storage buckets (including the private chat bucket), and their expected public/private visibility. It does not write to PostgreSQL or upload/delete Storage objects. A passing result is a configuration/schema check only; it does not replace functional or security testing and does not authorize switching production traffic.

## Database API access boundary

The application uses the Node.js PostgreSQL backend with a server-only service credential. The nine application tables, the `v_dashboard` view, and their ID sequences are not intended to be accessed directly through Supabase's Data API by browser roles. Direct table/view privileges and sequence usage were revoked from `anon` and `authenticated`, and default privileges in the `public` schema were tightened to avoid granting those roles access to newly created tables or sequences by default. RLS remains enabled on all nine application tables with no client policies; this is intentional while all application reads and writes are mediated by the backend. Do not add broad `TO authenticated` policies or re-grant direct table access without a reviewed client-side access design.
