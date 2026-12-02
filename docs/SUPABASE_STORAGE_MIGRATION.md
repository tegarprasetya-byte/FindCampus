# Supabase Storage plan

## Existing upload contract

The current backend accepts:
- Public item photos: JPG, JPEG, PNG, WEBP, GIF; max 5 MB per file.
- Profile photos and backgrounds: JPG, JPEG, PNG, WEBP, GIF; max 5 MB per file.
- Identity cards: JPG, JPEG, PNG, WEBP, GIF; max 5 MB.
- Claim evidence: the same image formats plus PDF; max 5 MB per file, up to 3 files.

The current code stores these under local `uploads/` and `private/` directories. Those files are not durable across ephemeral service instances or redeploys, so the backend must be changed to Supabase Storage before production migration.

## Bucket separation

| Bucket | Visibility | Content |
|---|---|---|
| `findcampus-public-media` | Public read | Item photos, chat images, profile photos, profile backgrounds |
| `findcampus-private-evidence` | Private | Identity cards and claim evidence |
| `findcampus-private-chat` | Private | Chat images; short-lived signed URLs only after participant authorization |

The SQL preparation is in `database/postgres/storage_buckets.sql`. It is intentionally not run automatically.

## Authorization rules

1. Browser clients must not receive the Supabase service-role key.
2. All uploads and deletes go through the Node.js backend.
3. Public media may be read publicly because those images are attached to public-facing reports/profiles. Chat images are private and never returned as public URLs.
4. Identity cards are readable only by authorized admins.
5. Claim evidence is readable only by admins, the claimant, and the report owner for the relevant claim. Do not assume that knowing an object path grants access.
6. Private file downloads must pass the same authorization checks as the existing backend routes, then return a short-lived signed URL or stream the file through the backend.
7. Validate MIME type, filename extension, and file signature server-side; filename extensions alone are not sufficient.
8. Generate storage object keys server-side. Do not use user-provided paths directly.
9. Delete an old object only after the database update to its replacement succeeds. Handle orphan cleanup separately.

## Migration steps

- Create the two buckets after reviewing and executing the SQL in the Supabase SQL Editor.
- Implement a storage helper in the backend using a server-only credential.
- Replace local-disk Multer storage with validated in-memory streaming or temporary-file upload to Storage.
- Update every URL producer and image deletion path.
- Add tests for public access, private denial, admin access, claimant/owner access, oversized files, invalid MIME/signature, and replacement rollback.
- Migrate existing files separately from SQL data; the MySQL dump only contained filenames, not file bytes.

## Not done yet

No bucket has been created by this repository commit. No Storage policy or object has been changed in the live Supabase project. Keep existing local uploads and MySQL deployment unchanged until the new storage flow is tested.
