BEGIN;

-- Preserve health/feedback records, anonymous rate accounting, and their RLS boundaries.
-- Drop only the new command interfaces after the corresponding application version is reverted.
DROP FUNCTION IF EXISTS public.consume_gemini_daily_quota(text, uuid);
DROP FUNCTION IF EXISTS public.create_student_health_log(uuid, text, numeric, integer, text, jsonb, uuid);
DROP FUNCTION IF EXISTS public.update_student_health_log_status(uuid, text);
DROP FUNCTION IF EXISTS public.submit_anonymous_feedback(text, uuid, text);
DROP FUNCTION IF EXISTS public.get_anonymous_feedback_status(text);
DROP FUNCTION IF EXISTS public.update_anonymous_feedback(uuid, text, text, text, text);

COMMIT;
NOTIFY pgrst, 'reload schema';