-- Short-lived chat presence for the authenticated chat page.
-- Only the service role used by the API can read or write these rows.
CREATE TABLE IF NOT EXISTS public.chat_presence (
  id_user integer PRIMARY KEY REFERENCES public.users(id_user) ON DELETE CASCADE,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  typing_report_id integer REFERENCES public.laporan(id_laporan) ON DELETE SET NULL,
  typing_to_user_id integer REFERENCES public.users(id_user) ON DELETE SET NULL,
  typing_until timestamptz
);
CREATE INDEX IF NOT EXISTS chat_presence_last_seen_idx ON public.chat_presence(last_seen_at);
ALTER TABLE public.chat_presence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chat_presence FROM anon, authenticated;
