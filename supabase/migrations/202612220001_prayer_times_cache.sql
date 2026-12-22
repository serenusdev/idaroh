-- Sprint B: public, read-only prayer schedule cache. Only the server cron writes it.
BEGIN;

CREATE TABLE IF NOT EXISTS public.prayer_times_cache (
  date date PRIMARY KEY,
  city_label text NOT NULL DEFAULT 'Cirebon',
  source text NOT NULL CHECK (source IN ('myquran_kemenag', 'adhan_fallback')),
  fajr text NOT NULL,
  sunrise text NOT NULL,
  dhuhr text NOT NULL,
  asr text NOT NULL,
  maghrib text NOT NULL,
  isha text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.prayer_times_cache ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.prayer_times_cache TO anon, authenticated;
GRANT ALL ON public.prayer_times_cache TO service_role;

DROP POLICY IF EXISTS prayer_times_cache_public_read ON public.prayer_times_cache;
CREATE POLICY prayer_times_cache_public_read
  ON public.prayer_times_cache
  FOR SELECT
  TO anon, authenticated
  USING (true);

COMMIT;

NOTIFY pgrst, 'reload schema';
