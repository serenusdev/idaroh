BEGIN;
SELECT no_plan();

INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  ('00000000-0000-0000-0000-000000001301', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w71-p1@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000001302', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w71-ko-a@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000001303', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w71-ko-b@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000001304', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w71-sa@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000001305', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w71-student@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now());

INSERT INTO public.profiles(id, email, full_name, status, member_type)
VALUES
  ('00000000-0000-0000-0000-000000001301', 'w71-p1@example.test', 'Pengurus Health', 'active', 'pengurus'),
  ('00000000-0000-0000-0000-000000001302', 'w71-ko-a@example.test', 'Koordinator Health A', 'active', 'pengurus'),
  ('00000000-0000-0000-0000-000000001303', 'w71-ko-b@example.test', 'Koordinator Health B', 'active', 'pengurus'),
  ('00000000-0000-0000-0000-000000001304', 'w71-sa@example.test', 'Super Admin Health', 'active', 'pengurus'),
  ('00000000-0000-0000-0000-000000001305', 'w71-student@example.test', 'Santri Health', 'active', 'santri');
INSERT INTO public.user_roles(user_id, role_id)
VALUES
  ('00000000-0000-0000-0000-000000001301', (SELECT id FROM public.roles WHERE key = 'pengurus')),
  ('00000000-0000-0000-0000-000000001302', (SELECT id FROM public.roles WHERE key = 'koordinator')),
  ('00000000-0000-0000-0000-000000001303', (SELECT id FROM public.roles WHERE key = 'koordinator')),
  ('00000000-0000-0000-0000-000000001304', (SELECT id FROM public.roles WHERE key = 'super_admin')),
  ('00000000-0000-0000-0000-000000001305', (SELECT id FROM public.roles WHERE key = 'santri'));
INSERT INTO public.teams(id, name, slug, status)
VALUES ('00000000-0000-0000-0000-000000001321', 'W71 Tim A', 'w71-team-a', 'active'),
       ('00000000-0000-0000-0000-000000001322', 'W71 Tim B', 'w71-team-b', 'active');
INSERT INTO public.team_members(team_id, user_id, team_role)
VALUES ('00000000-0000-0000-0000-000000001321', '00000000-0000-0000-0000-000000001302', 'coordinator'),
       ('00000000-0000-0000-0000-000000001322', '00000000-0000-0000-0000-000000001303', 'coordinator');
UPDATE public.students
SET id = '00000000-0000-0000-0000-000000001331', full_name = 'Santri Health A', is_active = true
WHERE profile_id = '00000000-0000-0000-0000-000000001305';
INSERT INTO public.students(id, nis, full_name, profile_id, is_active)
VALUES ('00000000-0000-0000-0000-000000001332', 'W71-NIS-B', 'Santri Health B', NULL, true);
INSERT INTO public.student_team_assignments(student_id, team_id, assigned_by)
VALUES ('00000000-0000-0000-0000-000000001331', '00000000-0000-0000-0000-000000001321', '00000000-0000-0000-0000-000000001301'),
       ('00000000-0000-0000-0000-000000001332', '00000000-0000-0000-0000-000000001322', '00000000-0000-0000-0000-000000001301');

CREATE FUNCTION public.wave71_as(p_user uuid) RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user::text, 'role', 'authenticated')::text, true);
END;
$$;

SELECT has_table('public', 'student_health_logs', 'health log table exists');
SELECT has_table('public', 'anonymous_feedback', 'anonymous feedback table exists');
SELECT policies_are('public', 'student_health_logs', ARRAY['student_health_logs_read_scope','wali_santri_internal_deny']);
SELECT policies_are('public', 'anonymous_feedback', ARRAY['anonymous_feedback_read_scope','wali_santri_internal_deny']);
SELECT ok(NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'anonymous_feedback' AND column_name IN ('user_id', 'actor_id', 'ip_address')), 'anonymous feedback table has no sender identity or IP columns');
SELECT ok(NOT has_table_privilege('authenticated', 'public.student_health_logs', 'INSERT'), 'health logs require the audited RPC');
SELECT ok(NOT has_table_privilege('authenticated', 'public.anonymous_feedback', 'INSERT'), 'feedback submissions require the anonymous RPC');
SELECT ok(NOT has_table_privilege('anon', 'public.anonymous_feedback', 'SELECT'), 'anonymous role cannot read the feedback table');
SELECT ok(has_function_privilege('anon', 'public.submit_anonymous_feedback(text,uuid,text)', 'EXECUTE'), 'anonymous role can submit feedback');
SELECT ok(has_function_privilege('anon', 'public.get_anonymous_feedback_status(text)', 'EXECUTE'), 'anonymous role can query tracking status');

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SELECT set_config('request.jwt.claim.role', 'anon', true);
SELECT set_config('test.wave71_tracking_code', public.submit_anonymous_feedback('akademik', NULL, 'Mohon jadwal belajar sore dibuat lebih konsisten.'), true);
SELECT matches(current_setting('test.wave71_tracking_code'), '^[a-f0-9]{32}$', 'submission returns a random opaque tracking code');
SELECT is((SELECT is_found FROM public.get_anonymous_feedback_status(current_setting('test.wave71_tracking_code'))), true, 'tracking code finds the corresponding feedback');
SELECT is((SELECT status FROM public.get_anonymous_feedback_status(current_setting('test.wave71_tracking_code'))), 'received', 'tracking status does not reveal message or identity');

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT public.wave71_as('00000000-0000-0000-0000-000000001302');
SELECT is((SELECT count(*)::int FROM public.student_health_logs), 0, 'coordinator starts with an empty scoped health log');
SELECT lives_ok($$SELECT public.create_student_health_log('00000000-0000-0000-0000-000000001331','Sakit perut dan mual sejak pagi',36.8,2,'routine','{}'::jsonb,NULL)$$, 'coordinator can record health in assigned team');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.attendance_exceptions WHERE user_id='00000000-0000-0000-0000-000000001305' AND type='sick' AND status='approved' AND date_from=(now() AT TIME ZONE 'Asia/Jakarta')::date AND date_to=date_from+1), 1, 'account-linked santri receives a WIB sick attendance exception');
SET LOCAL ROLE authenticated;
SELECT public.wave71_as('00000000-0000-0000-0000-000000001302');
SELECT lives_ok($$SELECT public.create_student_health_log('00000000-0000-0000-0000-000000001331','Sesak napas berat',40.0,0,'routine','{}'::jsonb,NULL)$$, 'red-flag symptoms are recorded while database escalates severity');
SELECT is((SELECT severity FROM public.student_health_logs WHERE symptoms='Sesak napas berat'), 'emergency', 'database forces emergency severity for red flags and high fever');
SELECT throws_ok($$SELECT public.create_student_health_log('00000000-0000-0000-0000-000000001332','Sakit perut dan mual',36.8,1,'routine','{}'::jsonb,NULL)$$, 'P0001', 'FORBIDDEN: student team scope required', 'coordinator cannot record another team health log');
SELECT is((SELECT count(*)::int FROM public.student_health_logs), 2, 'coordinator reads only health logs in assigned team');
SELECT throws_ok($$SELECT public.consume_gemini_daily_quota('health','00000000-0000-0000-0000-000000001332')$$, 'P0001', 'FORBIDDEN: student team scope required', 'coordinator cannot consume AI quota outside the student scope');

SELECT public.wave71_as('00000000-0000-0000-0000-000000001303');
SELECT is((SELECT count(*)::int FROM public.student_health_logs), 0, 'other coordinator cannot read the health log');
SELECT is((SELECT count(*)::int FROM public.anonymous_feedback), 0, 'other coordinator cannot read general anonymous feedback');

SELECT public.wave71_as('00000000-0000-0000-0000-000000001304');
SELECT is((SELECT count(*)::int FROM public.student_health_logs), 0, 'super_admin-only cannot read health logs');
SELECT throws_ok($$SELECT public.create_student_health_log('00000000-0000-0000-0000-000000001331','Sakit perut dan mual',36.8,0,'routine','{}'::jsonb,NULL)$$, 'P0001', 'FORBIDDEN: student team scope required', 'super_admin-only cannot write health logs');
SELECT throws_ok($$SELECT public.consume_gemini_daily_quota('health','00000000-0000-0000-0000-000000001331')$$, 'P0001', 'FORBIDDEN: student team scope required', 'super_admin-only cannot consume private health AI quota');

SELECT public.wave71_as('00000000-0000-0000-0000-000000001301');
SELECT is((SELECT care_status FROM public.update_student_health_log_status((SELECT id FROM public.student_health_logs WHERE symptoms='Sakit perut dan mual sejak pagi'),'referred')), 'referred', 'pengurus can update treatment status');
SELECT is((SELECT status FROM public.update_anonymous_feedback((SELECT id FROM public.anonymous_feedback WHERE category='akademik'),'responded','reviewed',NULL,'Jadwal akan ditinjau oleh pengurus.')), 'responded', 'pengurus can issue an official feedback response');
RESET ROLE;
SELECT ok(EXISTS (SELECT 1 FROM public.audit_logs WHERE event_name='feedback.anonymous_submitted' AND actor_id IS NULL AND actor_name='Anonim' AND NOT (payload ? 'message') AND NOT (payload ? 'tracking_code')), 'anonymous submission audit is actorless and contains no sender data or message');
SELECT ok((SELECT public.consume_gemini_daily_quota('feedback', NULL)), 'pengurus can consume a permitted feedback summary quota');

SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SET LOCAL ROLE anon;
SELECT is((SELECT status FROM public.get_anonymous_feedback_status(current_setting('test.wave71_tracking_code'))), 'responded', 'anonymous tracking reveals the official response after publication');

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;