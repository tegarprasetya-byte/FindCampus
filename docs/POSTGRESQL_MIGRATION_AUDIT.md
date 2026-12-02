# FindCampus PostgreSQL Migration Audit

Status: preparation and compatibility audit; application runtime is still on MySQL.

## Confirmed Supabase schema

Project: `findcampus-db` (PostgreSQL 17, Singapore).

The following tables currently contain imported rows:

| Table | Rows |
|---|---:|
| users | 5 |
| kategori | 9 |
| lokasi | 14 |
| laporan | 17 |
| verifikasi | 17 |
| klaim | 1 |
| notifikasi | 74 |
| chat | 8 |
| laporan_abuse | 1 |

All nine tables have RLS enabled. The existing Node backend uses its own JWT authentication, not Supabase Auth; do not create generic `auth.uid()` policies without redesigning identity mapping. The server must connect using a protected server-side PostgreSQL credential. Never expose a database password or service-role credential in frontend code.

## Compatibility issues verified in source

- The current runtime connection in `backend/config/db.js` still imports `mysql2/promise`.
- Application SQL still references the MySQL table name `user`; the imported PostgreSQL table is `users`.
- Application queries use `?` placeholders and several MySQL-only functions/syntax forms.
- Existing controllers expect mysql2 result shapes such as `[rows]`, `insertId`, and `affectedRows`.
- Existing transaction code uses mysql2 connection methods; PostgreSQL transactions must use one checked-out `pg` client for the entire transaction.
- `backend/utils/antrean.js` and `backend/utils/cronArchiver.js` contain MySQL interval syntax and need explicit PostgreSQL rewrites.
- Upload middleware writes to local disk. Render's ephemeral filesystem is not a durable store; private identity-card and claim evidence files must use private object storage, not a public bucket.
- Frontend API calls currently use relative `/api` paths and need a configurable Render API origin when deployed separately on Cloudflare Pages.

## Schema items to verify during controller conversion

- The PostgreSQL `notifikasi.status_baca` and `chat.status_baca` columns are boolean. Code comparing or assigning numeric 0/1 must be reviewed.
- PostgreSQL `users.email_terverifikasi` is boolean; code using numeric comparisons must be reviewed.
- The PostgreSQL `laporan` table has a `waktu` column as well as `tanggal_laporan`; source queries must be compared against the actual intended semantics before changing names.
- Confirm all remaining column names, nullability, defaults, and CHECK constraints against each controller before switching the runtime connection.

## Safe implementation order

1. Keep MySQL runtime unchanged while preparing and reviewing PostgreSQL queries.
2. Generate and commit npm lockfile changes together with the PostgreSQL driver; do not hand-edit lockfile metadata.
3. Convert each controller and utility with tests for SQL, returned IDs, row counts, booleans, and transactions.
4. Configure durable Supabase Storage buckets with separate public item images and private identity/evidence files.
5. Configure Cloudflare Pages API origin and Render CORS/Socket.IO origins.
6. Run end-to-end tests against a staging configuration before switching production traffic.

The original MySQL database is not modified by this audit.

## Authentication and profile controller audit

### `backend/controllers/authController.js`

The controller is not PostgreSQL-ready yet. It contains these MySQL dependencies:

- Every query targets `user`; PostgreSQL uses `users`.
- Parameter markers use `?`; PostgreSQL uses numbered parameters such as `$1`.
- OTP expiry uses `NOW() + INTERVAL ... MINUTE`.
- OTP resend cooldown uses `TIMESTAMPDIFF(SECOND, otp_dikirim, NOW())`.
- Boolean columns are compared/assigned as numeric values in several places (`email_terverifikasi = 1` and insert value `0`).
- Password reset relies on mysql2's `affectedRows`; PostgreSQL uses `rowCount`.
- New-user creation reads mysql2's `insertId`; PostgreSQL requires `INSERT ... RETURNING id_user`.
- Legacy plaintext-password upgrade must target `users` and be checked for race conditions.

Security behavior that must be preserved:
- OTP values are stored as hashes and compared using constant-time comparison.
- OTP is single-use for password reset.
- OTP attempt limits and resend cooldown must remain enforced.
- Login must retain account status and admin-role checks.
- JWT secret must remain mandatory; do not reintroduce a hardcoded fallback.

### `backend/controllers/profilController.js`

This controller also remains MySQL-specific:

- All queries use `user` instead of `users`.
- Queries use `?` parameters.
- Dashboard statistics use MySQL boolean-expression aggregation (`SUM(condition)`); PostgreSQL conversion should use `COUNT(*) FILTER (WHERE ...)` or `SUM(CASE WHEN ... THEN 1 ELSE 0 END)`.
- The controller assumes mysql2's nested result destructuring, but ordinary PostgreSQL `pg` results expose `rows` and `rowCount`.
- File deletion currently assumes uploaded files live on the local filesystem. That behavior must be replaced alongside storage migration, not silently retained on ephemeral hosting.

### Decision

Do not switch the shared database module to PostgreSQL yet. Other controllers, sockets, and scheduled jobs still use MySQL syntax and mysql2 result semantics. A global switch at this point would break unrelated features. Convert and test the application in isolated stages, then switch the shared runtime only after all database call sites are ready.

## Remaining backend call-site audit

The following modules were also checked on the migration branch and are still coupled to mysql2/MySQL behavior:

- `backend/middleware/authMiddleware.js`: reads the `user` table using `?` and expects mysql2's `[rows]` response.
- `backend/sockets/chatSocket.js`: reads/writes `user`, uses `?`, reads `insertId`, and compares unread status to numeric zero. Socket authentication already requires a configured `JWT_SECRET`.
- `backend/controllers/notifikasiController.js`: uses `?`, numeric writes/comparisons for boolean `status_baca`, and mysql2 result destructuring.
- `backend/controllers/klaimController.js`: uses MySQL transaction methods, `TIMESTAMPDIFF`, `FIND_IN_SET`, `user` joins, `?`, and MySQL affected-row/result conventions.
- `backend/controllers/laporanController.js`: uses MySQL transactions, `FOR UPDATE`, interval syntax, `LIKE` query construction, array binding via `IN (?)`, `IF()`, numeric writes to boolean confirmation fields, and `insertId`.
- `backend/controllers/adminController.js`: uses MySQL date functions including `TIMESTAMPDIFF` and `YEARWEEK`, `user` table references, `?`, boolean expressions, and affected-row/insert-ID conventions.
- `backend/utils/notify.js`: queries `user` and uses mysql2-style parameter binding.
- `backend/utils/matcher.js`: relies on MySQL array expansion for `IN (?)`; PostgreSQL needs explicit placeholders or `= ANY($1::text[])`.
- `backend/utils/antrean.js`: dynamically builds table/time predicates and uses MySQL interval placeholders.
- `backend/utils/cronArchiver.js`: uses MySQL interval syntax and affected-row result shape.
- `backend/controllers/chatController.js`: joins the MySQL `user` table and uses mysql2 result destructuring.
- `backend/config/db.js`: still creates the active MySQL pool.

The audit is intentionally not switching `backend/config/db.js` yet. Middleware, sockets, notifications, claims, reports, admin tools, matching, queue reminders, and archiving all depend on the same MySQL pool. Switching that one module before converting all call sites would break the application broadly.

## Read-only verification SQL

Run `database/postgres/verify_migration.sql` in the Supabase SQL Editor to inspect imported row counts, foreign-key orphan counts, and selected identity sequence maxima. It is read-only. Expected orphan counts are zero; row counts should match the known import snapshot unless the dataset has intentionally changed since import.

## Live Supabase verification (2026-12-02)

The read-only checks were executed against project `uqrvgjfdkaatqsuajqoo`:

- Row counts match the imported snapshot: users 5, kategori 9, lokasi 14, laporan 17, verifikasi 17, klaim 1, notifikasi 74, chat 8, laporan_abuse 1.
- All ten checked foreign-key orphan counts returned zero.
- Checked identity sequences are aligned with the current maximum IDs: users 9/9, laporan 20/20, chat 24/24, klaim 2/2 (sequence last_value / table max ID).

These checks confirm the imported rows and the checked relationships are consistent at the time of inspection. They do not prove that application controllers, authentication flows, file storage, or realtime features are PostgreSQL-ready.

## Supabase security posture review (2026-12-02)

Live Supabase checks show:

- RLS is enabled on all nine public data tables.
- Supabase Security Advisor reports `rls_enabled_no_policy` for all nine tables. This is consistent with the current design choice not to expose custom-JWT application data directly through the Supabase Data API; it also means direct `anon`/`authenticated` table access is denied by RLS until policies exist.
- The SQL grants catalog shows the standard Supabase `anon` and `authenticated` roles have table privileges on these objects. RLS currently blocks their row access because no policies exist. Do not add permissive policies as a quick fix.
- `v_dashboard` has `security_invoker=true`, which is the correct PostgreSQL 15+ view setting to respect caller RLS.
- The app's own JWT is not Supabase Auth. Any future direct Data API access requires a deliberate identity/authorization design; do not use `auth.uid()` policies as if the existing app JWT were a Supabase Auth session.
- The backend should use a server-side least-privilege PostgreSQL role where feasible. Never put a database password, service-role key, or secret key in frontend variables.

No Supabase permissions or RLS policies were changed during this review. Before production, decide whether to revoke unnecessary `anon`/`authenticated` grants (given that the current architecture uses a separate Node backend) and test the backend's actual database role. Keep the private identity-card and claim-evidence files inaccessible to public users.

## Full backend source scan

A fresh scan of the migration branch confirms the active backend remains MySQL-coupled in these areas:

- `authController.js`, `profilController.js`, `authMiddleware.js`: legacy `user` table name, `?` placeholders, mysql2 result destructuring; auth also uses MySQL interval and timestamp-difference functions, numeric writes to PostgreSQL boolean columns, `insertId`, and `affectedRows`.
- `laporanController.js`: MySQL transactions, `FOR UPDATE`, interval expressions, `IN (?)` array expansion, `IF()`, and MySQL result metadata.
- `klaimController.js`: MySQL transactions, `TIMESTAMPDIFF`, `FIND_IN_SET`, and MySQL result metadata.
- `adminController.js`: MySQL transactions, `TIMESTAMPDIFF`, `YEARWEEK`, interval expressions, `user` joins, `insertId`, and `affectedRows`.
- `chatController.js` and `sockets/chatSocket.js`: `user` joins, `IF()`, `?` placeholders, and `insertId`.
- `notifikasiController.js`: mysql2 result destructuring and integer comparisons against boolean `status_baca`.
- `antrean.js` and `cronArchiver.js`: MySQL interval syntax and affected-row metadata.
- `matcher.js`: MySQL `IN (?)` array expansion.
- `notify.js`: MySQL `user` table and mysql2 connection/query contract.
- `masterController.js` is mostly portable SQL, but still expects mysql2's `[rows]` result contract.
- `backend/config/db.js` still creates the MySQL pool; the root `package.json` still declares `mysql2` and does not yet declare `pg`.

### Storage migration status

A metadata-only query against `storage.buckets` returned no buckets. No physical uploads were migrated from the MySQL environment; the SQL import only brought across filename values. Before enabling uploads on the new host, create separate storage handling for public report/profile imagery and private identity-card / claim-evidence documents. Private files must not be put in a public bucket or copied into deployment artifacts. No bucket or storage policy was created in this pass.

### Conversion sequence / release gates

1. Add a pinned `pg` dependency and synchronized lockfile; create a separate PostgreSQL pool module without replacing the MySQL pool yet.
2. Build and test a small PostgreSQL repository/query layer; explicitly handle `rows`, `rowCount`, `RETURNING`, boolean values, placeholders, and checked-out-client transactions.
3. Convert and test authentication + middleware, preserving OTP cooldown, expiry, one-time reset, attempt limit, bcrypt upgrade, role checks, and JWT semantics.
4. Convert profile + master data; move file metadata to durable object storage before removing local-disk assumptions.
5. Convert reports and claims together, preserving row locks and transactional state changes.
6. Convert chat REST + Socket.IO, then notifications.
7. Convert admin, matcher, reminder queue, and archive cron.
8. Add automated tests for each route and workflow; test against a non-production Supabase branch or isolated test database.
9. Only after all call sites are converted and tests pass, switch the active pool and remove `mysql2` in a separate commit.
10. Deploy backend to Render and frontend to Cloudflare Pages only after environment variables, CORS, cookie domain behavior, upload storage, health checks, and Socket.IO have been verified.

No application source files or active database connections were switched during this audit. This avoids a partial migration that would break features still expecting mysql2.

## Preparasi koneksi PostgreSQL (2 Desember 2026)

- Ditambahkan `backend/config/postgresPool.js` sebagai factory pool PostgreSQL yang masih terisolasi dan belum menggantikan `backend/config/db.js`.
- Factory menerima `SUPABASE_DB_URL` atau `DATABASE_URL` dari environment proses; tidak membaca file konfigurasi lokal.
- TLS sertifikat diverifikasi dan tidak dapat dimatikan melalui opsi tuning.
- Pool default: maksimum 10 koneksi, idle timeout 30 detik, connection timeout 10 detik.
- Ditambahkan `backend/config/pgTransaction.js` untuk menjamin satu client dipakai selama transaksi.
- Ditambahkan tes unit untuk konfigurasi pool dan lifecycle transaksi.
- Perintah `npm test` dan workflow GitHub Actions telah disiapkan.

### Batas aktivasi

Factory PostgreSQL belum dihubungkan ke server aktif. Dependency `pg` belum ditambahkan karena lockfile belum dapat dibuat dan diverifikasi secara aman di lingkungan kerja ini. Aplikasi tetap menggunakan MySQL; jangan set environment baru atau mengubah deployment sampai dependency dan seluruh query consumer selesai dikonversi.
