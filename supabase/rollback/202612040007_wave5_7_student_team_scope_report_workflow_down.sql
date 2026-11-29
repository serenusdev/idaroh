BEGIN;

-- Keep the scope/RLS hardening and additive attribution columns. Reverting those
-- would restore super_admin access to private student records and discard the
-- explicit team assignments used to enforce koordinator scope. Roll back only
-- the newly introduced command entry points after the matching app release is
-- rolled back; the existing RPCs remain fail-closed and audited.
DROP FUNCTION IF EXISTS public.assign_student_to_team(uuid, uuid, boolean);
DROP FUNCTION IF EXISTS public.create_student_master(text, text, text, text, uuid, uuid);
DROP FUNCTION IF EXISTS public.update_student_master(uuid, text, text, text, text, boolean);
DROP FUNCTION IF EXISTS public.update_academic_term_rubric(uuid, jsonb);
DROP FUNCTION IF EXISTS public.verify_wave5_report_card(uuid);
DROP FUNCTION IF EXISTS public.publish_wave5_report_card(uuid);
DROP FUNCTION IF EXISTS public.create_report_batch_job(uuid, uuid, text);

COMMIT;
NOTIFY pgrst, 'reload schema';