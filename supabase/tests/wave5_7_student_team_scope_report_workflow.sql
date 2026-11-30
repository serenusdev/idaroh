BEGIN;
SELECT no_plan();

INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  ('00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w57-p1@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000000902', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w57-p2@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000000903', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w57-ko-a@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000000904', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w57-ko-b@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000000905', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w57-sa@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000000906', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w57-student-a@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000000907', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w57-student-b@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000000908', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w57-guardian@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000000909', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w57-yayasan@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now());

INSERT INTO public.profiles(id, email, full_name, status, member_type)
VALUES
  ('00000000-0000-0000-0000-000000000901', 'w57-p1@example.test', 'Pengurus Satu', 'active', 'pengurus'),
  ('00000000-0000-0000-0000-000000000902', 'w57-p2@example.test', 'Pengurus Dua', 'active', 'pengurus'),
  ('00000000-0000-0000-0000-000000000903', 'w57-ko-a@example.test', 'Koordinator A', 'active', 'pengurus'),
  ('00000000-0000-0000-0000-000000000904', 'w57-ko-b@example.test', 'Koordinator B', 'active', 'pengurus'),
  ('00000000-0000-0000-0000-000000000905', 'w57-sa@example.test', 'Super Admin Uji', 'active', 'pengurus'),
  ('00000000-0000-0000-0000-000000000906', 'w57-student-a@example.test', 'Santri A', 'active', 'santri'),
  ('00000000-0000-0000-0000-000000000907', 'w57-student-b@example.test', 'Santri B', 'active', 'santri'),
  ('00000000-0000-0000-0000-000000000908', 'w57-guardian@example.test', 'Wali Santri A', 'active', 'wali'),
  ('00000000-0000-0000-0000-000000000909', 'w57-yayasan@example.test', 'Yayasan Uji', 'active', 'yayasan');

INSERT INTO public.user_roles(user_id, role_id)
VALUES
  ('00000000-0000-0000-0000-000000000901', (SELECT id FROM public.roles WHERE key = 'pengurus')),
  ('00000000-0000-0000-0000-000000000902', (SELECT id FROM public.roles WHERE key = 'pengurus')),
  ('00000000-0000-0000-0000-000000000903', (SELECT id FROM public.roles WHERE key = 'koordinator')),
  ('00000000-0000-0000-0000-000000000904', (SELECT id FROM public.roles WHERE key = 'koordinator')),
  ('00000000-0000-0000-0000-000000000905', (SELECT id FROM public.roles WHERE key = 'super_admin')),
  ('00000000-0000-0000-0000-000000000906', (SELECT id FROM public.roles WHERE key = 'santri')),
  ('00000000-0000-0000-0000-000000000907', (SELECT id FROM public.roles WHERE key = 'santri')),
  ('00000000-0000-0000-0000-000000000908', (SELECT id FROM public.roles WHERE key = 'wali_santri')),
  ('00000000-0000-0000-0000-000000000909', (SELECT id FROM public.roles WHERE key = 'yayasan'));

INSERT INTO public.teams(id, name, slug, status)
VALUES
  ('00000000-0000-0000-0000-000000000920', 'W57 Tim A', 'w57-team-a', 'active'),
  ('00000000-0000-0000-0000-000000000921', 'W57 Tim B', 'w57-team-b', 'active');
INSERT INTO public.team_members(team_id, user_id, team_role)
VALUES
  ('00000000-0000-0000-0000-000000000920', '00000000-0000-0000-0000-000000000903', 'coordinator'),
  ('00000000-0000-0000-0000-000000000921', '00000000-0000-0000-0000-000000000904', 'coordinator');

UPDATE public.students
SET id = '00000000-0000-0000-0000-000000000930', full_name = 'Santri A', guardian_profile_id = '00000000-0000-0000-0000-000000000908', is_active = true
WHERE profile_id = '00000000-0000-0000-0000-000000000906';
UPDATE public.students
SET id = '00000000-0000-0000-0000-000000000931', full_name = 'Santri B', guardian_profile_id = NULL, is_active = true
WHERE profile_id = '00000000-0000-0000-0000-000000000907';
INSERT INTO public.student_team_assignments(student_id, team_id, assigned_by)
VALUES ('00000000-0000-0000-0000-000000000930', '00000000-0000-0000-0000-000000000920', '00000000-0000-0000-0000-000000000901');

INSERT INTO public.academic_terms(id, code, name, start_date, end_date)
VALUES
  ('00000000-0000-0000-0000-000000000940', 'W57-2099-A', 'W57 Semester A', DATE '2099-01-01', DATE '2099-06-30'),
  ('00000000-0000-0000-0000-000000000941', 'W57-2099-B', 'W57 Semester B', DATE '2099-07-01', DATE '2099-12-31');
UPDATE public.academic_terms SET is_locked = true WHERE id = '00000000-0000-0000-0000-000000000941';
INSERT INTO public.report_cards(id, student_id, term_id, status, drafted_by, updated_by)
VALUES
  ('00000000-0000-0000-0000-000000000950', '00000000-0000-0000-0000-000000000930', '00000000-0000-0000-0000-000000000940', 'draft', '00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000901'),
  ('00000000-0000-0000-0000-000000000951', '00000000-0000-0000-0000-000000000931', '00000000-0000-0000-0000-000000000940', 'draft', '00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000901'),
  ('00000000-0000-0000-0000-000000000952', '00000000-0000-0000-0000-000000000930', '00000000-0000-0000-0000-000000000941', 'published', '00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000901'),
  ('00000000-0000-0000-0000-000000000953', '00000000-0000-0000-0000-000000000931', '00000000-0000-0000-0000-000000000941', 'draft', NULL, NULL);
UPDATE public.report_cards
SET verified_by = '00000000-0000-0000-0000-000000000902', verified_at = now(), published_by = '00000000-0000-0000-0000-000000000901', published_at = now()
WHERE id = '00000000-0000-0000-0000-000000000952';

INSERT INTO public.batch_jobs(id, job_type, term_id, status, created_by, scope_team_id)
VALUES
  ('00000000-0000-0000-0000-000000000960', 'REPORT_CARD_BATCH_PDF', '00000000-0000-0000-0000-000000000940', 'queued', '00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000920'),
  ('00000000-0000-0000-0000-000000000961', 'REPORT_CARD_BATCH_PDF', '00000000-0000-0000-0000-000000000940', 'queued', '00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000921');
INSERT INTO public.stored_files(id, gdrive_file_id, folder_category, original_name, mime_type, byte_size, visibility, owner_profile_id, related_student_id, related_report_card_id)
VALUES
  ('00000000-0000-0000-0000-000000000970', 'w57-private-a', 'rapor', 'w57-private-a.pdf', 'application/pdf', 10, 'private_sensitive', '00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000930', '00000000-0000-0000-0000-000000000950'),
  ('00000000-0000-0000-0000-000000000971', 'w57-private-b', 'rapor', 'w57-private-b.pdf', 'application/pdf', 10, 'private_sensitive', '00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000931', '00000000-0000-0000-0000-000000000951'),
  ('00000000-0000-0000-0000-000000000972', 'w57-raw-ko-a', 'raw-imports', 'w57-raw-ko-a.csv', 'text/csv', 10, 'private_sensitive', '00000000-0000-0000-0000-000000000903', NULL, NULL),
  ('00000000-0000-0000-0000-000000000973', 'w57-published-a', 'rapor', 'w57-published-a.pdf', 'application/pdf', 10, 'private_sensitive', '00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000930', '00000000-0000-0000-0000-000000000952'),
  ('00000000-0000-0000-0000-000000000975', 'w57-archive', 'rapor', 'w57-archive.zip', 'application/zip', 100, 'private_sensitive', '00000000-0000-0000-0000-000000000901', NULL, NULL);
INSERT INTO public.batch_jobs(id, job_type, term_id, status, created_by, total_items, processed_items, archive_file_id, zip_gdrive_file_id, completed_at)
VALUES ('00000000-0000-0000-0000-000000000962', 'REPORT_CARD_BATCH_PDF', '00000000-0000-0000-0000-000000000941', 'completed', '00000000-0000-0000-0000-000000000901', 1, 1, '00000000-0000-0000-0000-000000000975', 'w57-archive', now());

CREATE FUNCTION public.wave57_as(p_user uuid) RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user::text, 'role', 'authenticated')::text, true);
END;
$$;

SELECT has_table('public', 'student_team_assignments', 'explicit student team scope exists');
SELECT has_column('public', 'policy_settings', 'mutabaah_backdate_days', 'Mutabaah backdate setting exists');
SELECT has_column('public', 'policy_settings', 'halaqah_backdate_days', 'Halaqah backdate setting exists');
SELECT policies_are('public', 'students', ARRAY['students_operational_select']);
SELECT policies_are('public', 'academic_terms', ARRAY['academic_terms_authenticated_read', 'academic_terms_guardian_published_read']);
SELECT policies_are('public', 'report_cards', ARRAY['report_cards_guardian_published', 'report_cards_operational_read', 'report_cards_student_published', 'report_cards_yayasan_published']);
SELECT policies_are('public', 'batch_jobs', ARRAY['batch_jobs_scoped_read','wali_santri_internal_deny']);
SELECT policies_are('public', 'stored_files', ARRAY['stored_files_delete', 'stored_files_insert', 'stored_files_select', 'stored_files_update']);
SELECT policies_are('public', 'student_team_assignments', ARRAY['student_team_assignments_visible','wali_santri_internal_deny']);
SELECT policies_are('public', 'mutabaah_logs', ARRAY['mutabaah_read_scope','wali_santri_internal_deny']);
SELECT policies_are('public', 'halaqah_logs', ARRAY['halaqah_read_scope','wali_santri_internal_deny']);
SELECT has_function('public', 'save_mutabaah_log', ARRAY['uuid', 'jsonb']);
SELECT has_function('public', 'save_mutabaah_log_for_date', ARRAY['uuid', 'date', 'jsonb']);
SELECT has_function('public', 'save_halaqah_log', ARRAY['uuid', 'date', 'text', 'text', 'integer', 'integer', 'text', 'text', 'text']);
SELECT has_function('public', 'assign_student_to_team', ARRAY['uuid', 'uuid', 'boolean']);
SELECT has_function('public', 'create_student_master', ARRAY['text', 'text', 'text', 'text', 'uuid', 'uuid']);
SELECT has_function('public', 'update_student_master', ARRAY['uuid', 'text', 'text', 'text', 'text', 'boolean']);
SELECT ok(NOT has_function_privilege('anon', 'public.assign_student_to_team(uuid,uuid,boolean)', 'EXECUTE'), 'anon cannot assign student teams');
SELECT ok(NOT has_function_privilege('anon', 'public.create_report_batch_job(uuid,uuid,text)', 'EXECUTE'), 'anon cannot queue report batches');

SET LOCAL ROLE authenticated;
SELECT public.wave57_as('00000000-0000-0000-0000-000000000903');
SELECT is((SELECT count(*)::int FROM public.students WHERE id IN ('00000000-0000-0000-0000-000000000930', '00000000-0000-0000-0000-000000000931')), 1, 'coordinator sees only the explicitly assigned santri');
SELECT is((SELECT count(*)::int FROM public.report_cards WHERE id = '00000000-0000-0000-0000-000000000950'), 1, 'coordinator reads assigned report card');
SELECT is((SELECT count(*)::int FROM public.report_cards WHERE id = '00000000-0000-0000-0000-000000000951'), 0, 'coordinator cannot read another team report card');
SELECT is((SELECT count(*)::int FROM public.student_team_assignments), 1, 'coordinator sees only assignments in own team');
SELECT is((SELECT count(*)::int FROM public.batch_jobs), 1, 'coordinator sees only jobs scoped to own team');
SELECT is((SELECT count(*)::int FROM public.stored_files WHERE id IN ('00000000-0000-0000-0000-000000000970', '00000000-0000-0000-0000-000000000971')), 1, 'coordinator reads files only for assigned students');
SELECT is((SELECT count(*)::int FROM public.stored_files WHERE id = '00000000-0000-0000-0000-000000000972'), 1, 'coordinator can read own private raw import metadata');
SELECT lives_ok($$INSERT INTO public.stored_files(gdrive_file_id,folder_category,original_name,mime_type,byte_size,visibility,owner_profile_id) VALUES ('w57-raw-ko-a-new','raw-imports','w57-raw-new.csv','text/csv',1,'private_sensitive','00000000-0000-0000-0000-000000000903')$$, 'coordinator can add own raw import metadata');
SELECT throws_ok($$SELECT public.upsert_wave5_report_card('00000000-0000-0000-0000-000000000931', '00000000-0000-0000-0000-000000000940', '{}'::jsonb, '[]'::jsonb, '{}'::jsonb, '{}'::jsonb, 'draft')$$, 'P0001', 'FORBIDDEN: report-card team scope required', 'coordinator cannot write a report card outside assigned teams');
SELECT throws_ok($$SELECT public.save_mutabaah_log_for_date('00000000-0000-0000-0000-000000000931', (now() AT TIME ZONE 'Asia/Jakarta')::date, '{}'::jsonb)$$, 'P0001', 'FORBIDDEN: student scope required', 'coordinator cannot write Mutabaah outside assigned teams');
SELECT lives_ok($$SELECT public.save_mutabaah_log_for_date('00000000-0000-0000-0000-000000000930', (now() AT TIME ZONE 'Asia/Jakarta')::date, '{}'::jsonb)$$, 'coordinator can write Mutabaah in assigned team');
SELECT throws_ok($$SELECT public.save_mutabaah_log_for_date('00000000-0000-0000-0000-000000000930', (now() AT TIME ZONE 'Asia/Jakarta')::date - 31, '{}'::jsonb)$$, 'P0001', 'LOG_DATE_OUT_OF_RANGE', 'Mutabaah backdate limit is enforced in WIB by the database');
SELECT lives_ok($$SELECT public.save_report_card_activity_summaries('00000000-0000-0000-0000-000000000940', jsonb_build_array(jsonb_build_object('student_id','00000000-0000-0000-0000-000000000930','attendance_summary',jsonb_build_object('source','auto_idaroh','present',1,'late',0,'excused',0,'tasks_completed',0,'reports_submitted',0,'violations_count',0,'violations_points',0,'synced_at_wib','2099-01-01 00:00:00 WIB'))))$$, 'coordinator can persist auto-sync summary for assigned student');
SELECT throws_ok($$SELECT public.save_report_card_activity_summaries('00000000-0000-0000-0000-000000000940', jsonb_build_array(jsonb_build_object('student_id','00000000-0000-0000-0000-000000000931','attendance_summary',jsonb_build_object('source','auto_idaroh','present',1,'late',0,'excused',0,'tasks_completed',0,'reports_submitted',0,'violations_count',0,'violations_points',0,'synced_at_wib','2099-01-01 00:00:00 WIB'))))$$, 'P0001', 'FORBIDDEN: report-card team scope required', 'coordinator cannot sync another team student');
SELECT lives_ok($$SELECT public.sync_term_activity_to_report_cards('00000000-0000-0000-0000-000000000940')$$, 'legacy sync command delegates to scoped audited behavior');
SELECT lives_ok($$SELECT public.save_halaqah_log('00000000-0000-0000-0000-000000000930', (now() AT TIME ZONE 'Asia/Jakarta')::date, 'ziyadah', 'Al-Baqarah', 1, 5, 'jayyid', '', '')$$, 'coordinator can save Halaqah in assigned team');
SELECT throws_ok($$SELECT public.save_halaqah_log('00000000-0000-0000-0000-000000000931', (now() AT TIME ZONE 'Asia/Jakarta')::date, 'ziyadah', 'Al-Baqarah', 1, 5, 'jayyid', '', '')$$, 'P0001', 'FORBIDDEN: student scope required', 'coordinator cannot write Halaqah outside assigned teams');
SELECT throws_ok($$SELECT public.save_halaqah_log('00000000-0000-0000-0000-000000000930', (now() AT TIME ZONE 'Asia/Jakarta')::date - 31, 'ziyadah', 'Al-Baqarah', 1, 5, 'jayyid', '', '')$$, 'P0001', 'INVALID_HALAQAH_SESSION_DATE', 'Halaqah backdate limit is enforced in WIB by the database');
SELECT is((SELECT scope_team_id FROM public.create_report_batch_job('00000000-0000-0000-0000-000000000940', '00000000-0000-0000-0000-000000000920', 'w57-ko-a-batch')), '00000000-0000-0000-0000-000000000920'::uuid, 'coordinator queues a batch only for own team');
SELECT is((SELECT id FROM public.create_report_batch_job('00000000-0000-0000-0000-000000000940', '00000000-0000-0000-0000-000000000920', 'w57-ko-a-batch')), (SELECT id FROM public.create_report_batch_job('00000000-0000-0000-0000-000000000940', '00000000-0000-0000-0000-000000000920', 'w57-ko-a-batch')), 'batch idempotency returns the same job');
SELECT throws_ok($$SELECT public.create_report_batch_job('00000000-0000-0000-0000-000000000940', '00000000-0000-0000-0000-000000000921', 'w57-ko-a-cross-team')$$, 'P0001', 'FORBIDDEN: batch team scope required', 'coordinator cannot queue a cross-team batch');
SELECT throws_ok($$SELECT public.create_report_batch_job('00000000-0000-0000-0000-000000000940', NULL, 'w57-ko-a-global')$$, 'P0001', 'TEAM_SCOPE_REQUIRED', 'coordinator cannot queue an organization-wide batch');
SELECT throws_ok($$SELECT public.create_student_master('Santri Ditolak')$$, 'P0001', 'FORBIDDEN: student master permission required', 'coordinator cannot create a master student');

SELECT public.wave57_as('00000000-0000-0000-0000-000000000904');
SELECT is((SELECT count(*)::int FROM public.students WHERE id = '00000000-0000-0000-0000-000000000930'), 0, 'different coordinator cannot read the assigned santri');

SELECT public.wave57_as('00000000-0000-0000-0000-000000000905');
SELECT is((SELECT count(*)::int FROM public.students WHERE id = '00000000-0000-0000-0000-000000000930'), 0, 'super_admin-only cannot read operational student PII');
SELECT is((SELECT count(*)::int FROM public.report_cards WHERE student_id = '00000000-0000-0000-0000-000000000930'), 0, 'super_admin-only cannot read private report cards');
SELECT is((SELECT count(*)::int FROM public.student_team_assignments), 0, 'super_admin-only cannot inspect student-team assignments');
SELECT is((SELECT count(*)::int FROM public.stored_files WHERE id IN ('00000000-0000-0000-0000-000000000970', '00000000-0000-0000-0000-000000000971')), 0, 'super_admin-only cannot read private report metadata');
SELECT is((SELECT count(*)::int FROM public.stored_files WHERE id = '00000000-0000-0000-0000-000000000972'), 0, 'super_admin-only cannot read private raw import metadata');
SELECT throws_ok($$SELECT public.save_halaqah_log('00000000-0000-0000-0000-000000000930', (now() AT TIME ZONE 'Asia/Jakarta')::date, 'ziyadah', 'Al-Baqarah', 1, 5, 'jayyid', '', '')$$, 'P0001', 'FORBIDDEN: student scope required', 'super_admin-only cannot write Halaqah');
SELECT throws_ok($$SELECT public.save_report_card_activity_summaries('00000000-0000-0000-0000-000000000940', '[]'::jsonb)$$, 'P0001', 'FORBIDDEN: report-card sync permission required', 'super_admin-only cannot auto-sync operational activity');
SELECT throws_ok($$SELECT public.sync_term_activity_to_report_cards('00000000-0000-0000-0000-000000000940')$$, 'P0001', 'FORBIDDEN: report-card sync permission required', 'super_admin-only cannot use the legacy sync wrapper');
SELECT throws_ok($$SELECT public.create_report_batch_job('00000000-0000-0000-0000-000000000940', '00000000-0000-0000-0000-000000000920', 'w57-sa-batch')$$, 'P0001', 'FORBIDDEN: report batch permission required', 'super_admin-only cannot queue report batches');

SELECT public.wave57_as('00000000-0000-0000-0000-000000000906');
SELECT is((SELECT count(*)::int FROM public.students WHERE id = '00000000-0000-0000-0000-000000000930'), 1, 'santri can read own linked student record');
SELECT is((SELECT count(*)::int FROM public.report_cards WHERE student_id = '00000000-0000-0000-0000-000000000930'), 1, 'santri can read only own published report card');
SELECT lives_ok($$SELECT public.save_mutabaah_log('00000000-0000-0000-0000-000000000930', '{}'::jsonb)$$, 'legacy Mutabaah RPC delegates to the guarded date-scoped RPC');

SELECT public.wave57_as('00000000-0000-0000-0000-000000000908');
SELECT is((SELECT count(*)::int FROM public.students), 1, 'guardian can read only the student linked by guardian_profile_id');
SELECT is((SELECT count(*)::int FROM public.report_cards), 1, 'guardian can read only linked published report cards');
SELECT is((SELECT count(*)::int FROM public.academic_terms), 1, 'guardian can read term metadata for linked published report');
SELECT is((SELECT count(*)::int FROM public.stored_files WHERE related_student_id = '00000000-0000-0000-0000-000000000930'), 1, 'guardian reads only the file for the exact published report card');

SELECT public.wave57_as('00000000-0000-0000-0000-000000000909');
SELECT is((SELECT count(*)::int FROM public.report_cards), 1, 'yayasan oversight reads published reports only');
SELECT is((SELECT count(*)::int FROM public.report_cards WHERE status = 'draft'), 0, 'yayasan cannot read draft reports');
SELECT is((SELECT count(*)::int FROM public.batch_jobs), 1, 'yayasan sees only completed batch jobs with an archive');
SELECT is((SELECT count(*)::int FROM public.stored_files WHERE id IN ('00000000-0000-0000-0000-000000000973', '00000000-0000-0000-0000-000000000975')), 2, 'yayasan can read only published report and completed archive metadata');
SELECT is((SELECT count(*)::int FROM public.stored_files WHERE folder_category = 'raw-imports'), 0, 'yayasan cannot read raw import metadata');

SELECT public.wave57_as('00000000-0000-0000-0000-000000000901');
SELECT is((SELECT count(*)::int FROM public.students), 2, 'pengurus can read the full operational roster');
SELECT throws_ok($$SELECT public.verify_wave5_report_card('00000000-0000-0000-0000-000000000950')$$, 'P0001', 'SELF_REVIEW_FORBIDDEN', 'draft author cannot verify their own report card');
SELECT throws_ok($$SELECT public.verify_wave5_report_card('00000000-0000-0000-0000-000000000953')$$, 'P0001', 'SELF_REVIEW_FORBIDDEN', 'legacy draft without a known editor cannot be verified');
SELECT throws_ok($$SELECT public.create_report_batch_job('00000000-0000-0000-0000-000000000941', NULL, 'w57-org-key')$$, 'P0001', 'TERM_NOT_FOUND_OR_LOCKED', 'batch rejects locked or unavailable term');
SELECT is((SELECT id FROM public.create_report_batch_job('00000000-0000-0000-0000-000000000940', NULL, 'w57-org-key')), (SELECT id FROM public.create_report_batch_job('00000000-0000-0000-0000-000000000940', NULL, 'w57-org-key')), 'pengurus organization batch is idempotent');
SELECT throws_ok($$SELECT public.create_report_batch_job('00000000-0000-0000-0000-000000000941', NULL, 'w57-org-key')$$, 'P0001', 'IDEMPOTENCY_KEY_REUSED', 'idempotency key cannot be reused for a different term');
SELECT is(public.assign_student_to_team('00000000-0000-0000-0000-000000000931', '00000000-0000-0000-0000-000000000920', true) IS NOT NULL, true, 'pengurus can explicitly assign a santri to a team');
RESET ROLE;
SELECT ok(EXISTS (SELECT 1 FROM public.audit_logs WHERE event_name = 'student.team_assigned' AND actor_id = '00000000-0000-0000-0000-000000000901' AND actor_name = 'Pengurus Satu'), 'team assignment audit records actor name atomically');
SET LOCAL ROLE authenticated;
SELECT public.wave57_as('00000000-0000-0000-0000-000000000901');
SELECT matches((SELECT created.nis FROM public.create_student_master('Santri Non Gawai', 'L', 'Kamar 3', 'Halaqah A', NULL, NULL) AS created), '^IDH-[0-9]{4}-[0-9]{4,}$', 'new non-gadget student receives an immutable generated NIS');
SELECT is((SELECT created.profile_id IS NULL FROM public.create_student_master('Santri Non Gawai Dua', 'P', NULL, NULL, NULL, NULL) AS created), true, 'student master supports a nullable profile_id');
RESET ROLE;
SELECT ok(EXISTS (SELECT 1 FROM public.audit_logs WHERE event_name = 'student.created' AND actor_id = '00000000-0000-0000-0000-000000000901' AND actor_name = 'Pengurus Satu'), 'student creation audit records actor name atomically');
SET LOCAL ROLE authenticated;
SELECT public.wave57_as('00000000-0000-0000-0000-000000000902');
SELECT is((SELECT status FROM public.report_cards WHERE id='00000000-0000-0000-0000-000000000950'), 'draft', 'the report remains draft before a different pengurus verifies it');
SELECT is((SELECT status FROM public.verify_wave5_report_card('00000000-0000-0000-0000-000000000950')), 'verified', 'a different pengurus can verify the draft');
SELECT throws_ok($$SELECT public.publish_wave5_report_card('00000000-0000-0000-0000-000000000950')$$, 'P0001', 'SELF_REVIEW_FORBIDDEN', 'verifier cannot publish their own review');

SELECT public.wave57_as('00000000-0000-0000-0000-000000000901');
SELECT is((SELECT status FROM public.publish_wave5_report_card('00000000-0000-0000-0000-000000000950')), 'published', 'a different pengurus can publish a verified report');
RESET ROLE;
SELECT ok(EXISTS (SELECT 1 FROM public.audit_logs WHERE event_name = 'academic.report_card_published' AND actor_id = '00000000-0000-0000-0000-000000000901' AND actor_name = 'Pengurus Satu'), 'report publication audit records actor name atomically');

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;