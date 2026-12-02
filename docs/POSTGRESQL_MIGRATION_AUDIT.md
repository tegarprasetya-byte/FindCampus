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
