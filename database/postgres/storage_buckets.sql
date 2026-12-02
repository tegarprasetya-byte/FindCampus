-- FindCampus Supabase Storage bucket preparation.
-- REVIEW ONLY: this file is not executed automatically.
-- Uploads remain handled by the Node.js backend using a server-side service credential.
-- Never expose the service-role key to the browser.

BEGIN;

-- Publicly readable item photos, avatars, and profile backgrounds.
-- storage.objects RLS has no anon/authenticated policies; browser reads/writes are denied by RLS.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'findcampus-public-media',
  'findcampus-public-media',
  TRUE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']::text[]
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Private identity-card and claim evidence (images and PDF).
-- No public read access. Backend must authorize each download.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'findcampus-private-evidence',
  'findcampus-private-evidence',
  FALSE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']::text[]
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('findcampus-private-chat','findcampus-private-chat',FALSE,5242880,ARRAY['image/jpeg','image/png','image/webp','image/gif']::text[])
ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name,public=EXCLUDED.public,file_size_limit=EXCLUDED.file_size_limit,allowed_mime_types=EXCLUDED.allowed_mime_types;

COMMIT;

-- Intentionally no storage.objects policies are created here:
-- * browser roles (anon/authenticated) must not upload, update, or delete objects directly.
-- * public media can be read via its public object URL.
-- * private evidence and chat are accessible only through authenticated backend routes
--   that authorize the requester before generating short-lived signed URLs.
