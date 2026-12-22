-- Rollback Sprint B prayer schedule cache.
BEGIN;

DROP POLICY IF EXISTS prayer_times_cache_public_read ON public.prayer_times_cache;
DROP TABLE IF EXISTS public.prayer_times_cache;

COMMIT;

NOTIFY pgrst, 'reload schema';
