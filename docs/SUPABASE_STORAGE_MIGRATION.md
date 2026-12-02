# Supabase Storage plan

## Existing upload contract

The current backend accepts:
- Public item photos: JPG, JPEG, PNG, WEBP, GIF; max 5 MB per file.
- Profile photos and backgrounds: JPG, JPEG, PNG, WEBP, GIF; max 5 MB per file.
- Identity cards: JPG, JPEG, PNG, WEBP, GIF; max 5 MB.
- Claim evidence: the same image formats plus PDF; max 5 MB per file, up to 3 files.
- Chat images: JPG, JPEG, PNG, WEBP, GIF; max 5 MB per file.

The current code stores these under local `uploads/` and `private/` directories. Those files are not durable across ephemeral service instances or redeploys, so the backend must be changed to Supabase Storage before production migration.

## Bucket separation

| Bucket | Visibility | Content |
|---|---|---|
| `findcampus-public-media` | Public read | Item photos, profile photos, profile backgrounds |
| `findcampus-private-evidence` | Private | Identity cards and claim evidence |
| `findcampus-private-chat` | Private | Chat images; short-lived signed URLs only after participant authorization |

The SQL preparation is in `database/postgres/storage_buckets.sql`; the PostgreSQL runtime also ensures all three bucket settings at startup.

## Authorization rules

1. Browser clients must not receive the Supabase service-role key.
2. All uploads and deletes go through the Node.js backend.
3. Public media may be read publicly because those images are attached to public-facing reports/profiles. Chat images are private and never returned as public URLs.
4. Identity cards are readable only by authorized admins.
5. Claim evidence is readable only by admins, the claimant, and the report owner for the relevant claim. Do not assume that knowing an object path grants access.
6. Private file downloads must pass the same authorization checks as the existing backend routes, then return a short-lived signed URL (3 minutes for chat/evidence; helper caps all signed URLs at 10 minutes).
7. Validate MIME type, filename extension, and file signature server-side; filename extensions alone are not sufficient.
8. Generate storage object keys server-side. Do not use user-provided paths directly.
9. Delete an old object only after the database update to its replacement succeeds. Handle orphan cleanup separately.

## Migration steps

- Ensure all three buckets exist with the intended visibility and 5 MiB/type restrictions.
- Keep Storage operations in the backend using the server-only service credential; never expose it to the browser.
- Replace local-disk Multer storage with validated in-memory streaming or temporary-file upload to Storage.
- Update every URL producer and image deletion path.
- Add tests for public access, private denial, admin access, claimant/owner access, oversized files, invalid MIME/signature, and replacement rollback.
- Migrate existing files separately from SQL data; the MySQL dump only contained filenames, not file bytes.

## Current verified state

- Live buckets: `findcampus-public-media` is public; `findcampus-private-evidence` and `findcampus-private-chat` are private. All enforce 5 MiB and the intended MIME allowlist.
- `storage.objects` has RLS enabled and no browser policies. A read-only query executed as `anon` returned zero visible objects. Backend uploads/deletes and signed URL creation use the server-only service credential.
- Chat history and realtime events issue 3-minute signed URLs only after PostgreSQL conversation authorization. Claim evidence is available to admins, claimants, and the related report owner; identity cards remain admin-only.
- Storage currently contains zero objects, so no live file bytes were changed or migrated. Existing local uploads and MySQL deployment remain untouched. Before production use, migrate the original media and run end-to-end tests against a deployed backend.
