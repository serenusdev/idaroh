BEGIN;
SELECT plan(21);

SELECT has_table('public','students','students exists');
SELECT has_table('public','academic_terms','academic_terms exists');
SELECT has_table('public','report_cards','report_cards exists');
SELECT has_table('public','batch_jobs','batch_jobs exists');
SELECT policies_are('public','students', ARRAY['students_operational_select']);
SELECT policies_are('public','academic_terms', ARRAY['academic_terms_authenticated_read','academic_terms_guardian_published_read']);
SELECT policies_are('public','report_cards', ARRAY['report_cards_guardian_published','report_cards_operational_read','report_cards_student_published','report_cards_yayasan_published']);
SELECT policies_are('public','batch_jobs', ARRAY['batch_jobs_scoped_read','wali_santri_internal_deny']);
SELECT has_table('public','student_team_assignments','explicit coordinator scope relation exists');
SELECT has_column('public','report_cards','verified_by','report-card reviewer identity is persisted');
SELECT has_column('public','batch_jobs','idempotency_key','batch idempotency is persisted');
SELECT ok(NOT has_table_privilege('authenticated','public.report_cards','INSERT'), 'authenticated cannot bypass report-card command RPCs');
SELECT ok(NOT has_table_privilege('authenticated','public.report_cards','UPDATE'), 'authenticated cannot directly update report cards');
SELECT ok(NOT has_table_privilege('authenticated','public.report_cards','DELETE'), 'authenticated cannot directly delete report cards');
SELECT has_function('public','verify_report_card_public', ARRAY['text'],'public verification RPC exists');
SELECT ok(has_function_privilege('anon', 'public.verify_report_card_public(text)', 'EXECUTE'), 'anonymous can call only the public verification RPC');
SELECT ok(has_function_privilege('authenticated', 'public.verify_report_card_public(text)', 'EXECUTE'), 'authenticated can call the public verification RPC');
SELECT ok(NOT has_function_privilege('anon', 'public.upsert_wave5_report_card(uuid,uuid,jsonb,jsonb,jsonb,jsonb,text)', 'EXECUTE'), 'anonymous cannot mutate report cards');
SELECT ok(NOT has_function_privilege('anon', 'public.save_report_card_activity_summaries(uuid,jsonb)', 'EXECUTE'), 'anonymous cannot sync activity');
SELECT ok(NOT has_function_privilege('anon', 'public.sync_term_activity_to_report_cards(uuid)', 'EXECUTE'), 'anonymous cannot call the legacy compatibility sync wrapper');
SELECT ok(NOT has_function_privilege('anon', 'public.verify_wave5_report_card(uuid)', 'EXECUTE'), 'anonymous cannot verify report cards');

SELECT * FROM finish();
ROLLBACK;
