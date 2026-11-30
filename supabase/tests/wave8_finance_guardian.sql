BEGIN;
SELECT no_plan();

INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  ('00000000-0000-0000-0000-000000008801', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w8-pengurus@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000008802', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w8-santri@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000008803', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w8-guardian@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000008804', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w8-other-guardian@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000008805', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w8-super-admin@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000008806', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w8-yayasan@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000008807', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w8-reviewer@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now());

INSERT INTO public.profiles(id, email, full_name, status, member_type)
VALUES
  ('00000000-0000-0000-0000-000000008801', 'w8-pengurus@example.test', 'Pengurus Wave 8', 'active', 'pengurus'),
  ('00000000-0000-0000-0000-000000008802', 'w8-santri@example.test', 'Santri Wave 8', 'active', 'santri'),
  ('00000000-0000-0000-0000-000000008803', 'w8-guardian@example.test', 'Wali Wave 8', 'active', 'lainnya'),
  ('00000000-0000-0000-0000-000000008804', 'w8-other-guardian@example.test', 'Wali Lain Wave 8', 'active', 'lainnya'),
  ('00000000-0000-0000-0000-000000008805', 'w8-super-admin@example.test', 'Super Admin Wave 8', 'active', 'pengurus'),
  ('00000000-0000-0000-0000-000000008806', 'w8-yayasan@example.test', 'Yayasan Wave 8', 'active', 'yayasan'),
  ('00000000-0000-0000-0000-000000008807', 'w8-reviewer@example.test', 'Pengurus Reviewer Wave 8', 'active', 'pengurus');

INSERT INTO public.user_roles(user_id, role_id)
VALUES
  ('00000000-0000-0000-0000-000000008801', (SELECT id FROM public.roles WHERE key = 'pengurus')),
  ('00000000-0000-0000-0000-000000008802', (SELECT id FROM public.roles WHERE key = 'santri')),
  ('00000000-0000-0000-0000-000000008803', (SELECT id FROM public.roles WHERE key = 'wali_santri')),
  ('00000000-0000-0000-0000-000000008804', (SELECT id FROM public.roles WHERE key = 'wali_santri')),
  ('00000000-0000-0000-0000-000000008805', (SELECT id FROM public.roles WHERE key = 'super_admin')),
  ('00000000-0000-0000-0000-000000008806', (SELECT id FROM public.roles WHERE key = 'yayasan')),
  ('00000000-0000-0000-0000-000000008807', (SELECT id FROM public.roles WHERE key = 'pengurus'));

UPDATE public.students
SET id = '00000000-0000-0000-0000-000000008831', full_name = 'Santri Keuangan A', guardian_profile_id = '00000000-0000-0000-0000-000000008803', is_active = true
WHERE profile_id = '00000000-0000-0000-0000-000000008802';
INSERT INTO public.students(id, nis, full_name, profile_id, guardian_profile_id, is_active)
VALUES
  ('00000000-0000-0000-0000-000000008832', 'W8-NIS-B', 'Santri Keuangan B', NULL, '00000000-0000-0000-0000-000000008804', true);
INSERT INTO public.academic_terms(id, code, name, start_date, end_date)
VALUES ('00000000-0000-0000-0000-000000008840', 'W8-2026', 'Semester W8 2026', '2026-07-01', '2026-12-31');
INSERT INTO public.report_cards(id, student_id, term_id, status)
VALUES
  ('00000000-0000-0000-0000-000000008841', '00000000-0000-0000-0000-000000008831', '00000000-0000-0000-0000-000000008840', 'published'),
  ('00000000-0000-0000-0000-000000008842', '00000000-0000-0000-0000-000000008832', '00000000-0000-0000-0000-000000008840', 'published');
INSERT INTO public.stored_files(id, gdrive_file_id, folder_category, original_name, mime_type, byte_size, visibility, owner_profile_id, related_student_id, related_report_card_id)
VALUES
  ('00000000-0000-0000-0000-000000008851', 'w8-report-a', 'rapor', 'rapor-a.pdf', 'application/pdf', 100, 'private_sensitive', '00000000-0000-0000-0000-000000008801', '00000000-0000-0000-0000-000000008831', '00000000-0000-0000-0000-000000008841'),
  ('00000000-0000-0000-0000-000000008852', 'w8-report-b', 'rapor', 'rapor-b.pdf', 'application/pdf', 100, 'private_sensitive', '00000000-0000-0000-0000-000000008801', '00000000-0000-0000-0000-000000008832', '00000000-0000-0000-0000-000000008842'),
  ('00000000-0000-0000-0000-000000008853', 'w8-receipt-a', 'finance', 'receipt-a.pdf', 'application/pdf', 100, 'private_sensitive', '00000000-0000-0000-0000-000000008801', '00000000-0000-0000-0000-000000008831', NULL),
  ('00000000-0000-0000-0000-000000008854', 'w8-receipt-b', 'finance', 'receipt-b.pdf', 'application/pdf', 100, 'private_sensitive', '00000000-0000-0000-0000-000000008801', '00000000-0000-0000-0000-000000008832', NULL);

CREATE FUNCTION public.wave8_as(p_user uuid) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user::text, 'role', 'authenticated')::text, true);
END;
$$;

SELECT has_table('public', 'student_pocket_ledger', 'pocket ledger table exists');
SELECT has_table('public', 'tuition_payments', 'tuition payment table exists');
SELECT policies_are('public', 'student_pocket_ledger', ARRAY['student_pocket_ledger_read_scope']);
SELECT policies_are('public', 'tuition_payments', ARRAY['tuition_payments_read_scope']);
SELECT ok(NOT has_table_privilege('authenticated', 'public.student_pocket_ledger', 'INSERT'), 'ledger mutations require the transaction RPC');
SELECT ok(NOT has_table_privilege('authenticated', 'public.tuition_payments', 'INSERT'), 'tuition mutations require audited RPCs');
SELECT ok(NOT has_table_privilege('anon', 'public.tuition_payments', 'SELECT'), 'anonymous role cannot read tuition payments');
SELECT ok(has_function_privilege('authenticated', 'public.record_pocket_transaction(uuid,text,numeric,text,uuid)', 'EXECUTE'), 'authenticated callers can reach the guarded ledger RPC');
SELECT ok(NOT has_function_privilege('anon', 'public.record_pocket_transaction(uuid,text,numeric,text,uuid)', 'EXECUTE'), 'anonymous callers cannot execute the ledger RPC');
SELECT ok(pg_get_functiondef('public.record_pocket_transaction(uuid,text,numeric,text,uuid)'::regprocedure) LIKE '%FOR UPDATE%', 'ledger RPC serializes transactions on the student row');
SELECT has_function('public', 'get_guardian_portal_summary', ARRAY['uuid'], 'guardian summary RPC is present');
SELECT ok(EXISTS (SELECT 1 FROM public.roles WHERE key='wali_santri'), 'wali_santri is seeded as a canonical role');
SELECT throws_ok($$INSERT INTO public.user_roles(user_id,role_id) VALUES ('00000000-0000-0000-0000-000000008803',(SELECT id FROM public.roles WHERE key='santri'))$$,
  'P0001', 'WALI_ROLE_MUST_BE_STANDALONE', 'wali role cannot be combined with operational roles');

SET LOCAL ROLE authenticated;
SELECT public.wave8_as('00000000-0000-0000-0000-000000008801');
SELECT lives_ok($$SELECT public.record_pocket_transaction('00000000-0000-0000-0000-000000008831','deposit',100,'Titipan awal',NULL)$$, 'pengurus records an initial deposit');
SELECT is((SELECT balance_after FROM public.student_pocket_ledger WHERE student_id='00000000-0000-0000-0000-000000008831'), 100::numeric, 'deposit balance is calculated in the database');
SELECT lives_ok($$SELECT public.record_pocket_transaction('00000000-0000-0000-0000-000000008831','withdrawal',40,'Penarikan',NULL)$$, 'pengurus records a withdrawal within balance');
SELECT is((SELECT balance_after FROM public.student_pocket_ledger WHERE student_id='00000000-0000-0000-0000-000000008831' AND tx_type='withdrawal'), 60::numeric, 'withdrawal leaves the correct balance');
SELECT throws_ok($$SELECT public.record_pocket_transaction('00000000-0000-0000-0000-000000008831','withdrawal',61,'Melebihi saldo',NULL)$$, 'P0001', 'INSUFFICIENT_POCKET_BALANCE', 'withdrawal cannot make the balance negative');
SELECT lives_ok($$SELECT public.submit_tuition_payment('00000000-0000-0000-0000-000000008831','2026-11-19',250000,NULL)$$, 'pengurus can record the tuition payment');
SELECT is((SELECT billing_month FROM public.tuition_payments WHERE student_id='00000000-0000-0000-0000-000000008831'), '2026-11-01'::date, 'billing month is normalized to its first day');
RESET ROLE;
UPDATE public.tuition_payments SET receipt_file_id='00000000-0000-0000-0000-000000008853' WHERE student_id='00000000-0000-0000-0000-000000008831';
SET LOCAL ROLE authenticated;

SELECT public.wave8_as('00000000-0000-0000-0000-000000008803');
SELECT is(app.is_active_member(), false, 'wali_santri is excluded from active operational membership');
SELECT is(app.is_active_guardian(), true, 'linked wali_santri is active for the portal-only RLS path');
SELECT is(app.has_any_role('santri'), false, 'wali role does not inherit santri capabilities');
SELECT ok(EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='profiles'
  AND policyname='wali_santri_internal_deny' AND permissive='RESTRICTIVE'), 'restrictive deny policy covers unrelated internal tables');
SELECT is((SELECT count(*)::int FROM public.profiles), 0, 'wali cannot enumerate operational profiles');
SELECT is((SELECT count(*)::int FROM public.students), 1, 'wali sees only the student linked to the account');
SELECT throws_ok($$SELECT public.submit_tuition_payment('00000000-0000-0000-0000-000000008831','2026-11-01',250000,NULL)$$, 'P0001', 'FORBIDDEN: tuition submission requires pengurus', 'wali_santri is read-only and cannot submit payments');
SELECT throws_ok($$SELECT public.record_pocket_transaction('00000000-0000-0000-0000-000000008831','deposit',100,'Tidak berwenang',NULL)$$, 'P0001', 'UNAUTHORIZED', 'guardian cannot mutate pocket ledger');
SELECT is((SELECT count(*)::int FROM public.student_pocket_ledger), 2, 'guardian sees only the linked child pocket ledger');
SELECT is((SELECT count(*)::int FROM public.tuition_payments), 1, 'guardian sees the linked child tuition payment');
SELECT is((SELECT count(*)::int FROM public.report_cards), 1, 'wali reads only published report rows for the linked child');
SELECT is((SELECT count(*)::int FROM public.stored_files WHERE folder_category='rapor'), 1, 'wali can read only the linked child published report PDF metadata');
SELECT is((SELECT count(*)::int FROM public.stored_files WHERE id='00000000-0000-0000-0000-000000008853'), 1, 'wali can read the linked child receipt metadata');
SELECT is((SELECT count(*)::int FROM public.stored_files WHERE id='00000000-0000-0000-0000-000000008854'), 0, 'wali cannot read another family receipt metadata');
SELECT is((SELECT count(*)::int FROM public.student_health_logs), 0, 'wali cannot query raw clinical logs');
SELECT is((SELECT count(*)::int FROM public.gate_passes), 0, 'wali cannot query raw gate-pass rows or QR data');
SELECT is(public.get_pocket_balance('00000000-0000-0000-0000-000000008831'), 60::numeric, 'guardian can read the linked child balance');
SELECT ok(jsonb_typeof(public.get_guardian_portal_summary('00000000-0000-0000-0000-000000008831')) = 'object', 'guardian receives the scoped portal summary');
SELECT ok(NOT (public.get_guardian_portal_summary('00000000-0000-0000-0000-000000008831')::text ~ 'symptoms|ai_triage|qr_token|tajwid_errors|notes'), 'portal summary omits clinical notes, QR tokens, and internal halaqah notes');
SELECT throws_ok($$SELECT public.get_guardian_portal_summary('00000000-0000-0000-0000-000000008832')$$, 'P0001', 'FORBIDDEN: guardian relationship required', 'guardian portal rejects a student outside the relationship');

SELECT public.wave8_as('00000000-0000-0000-0000-000000008805');
SELECT is((SELECT count(*)::int FROM public.student_pocket_ledger), 0, 'pure super_admin cannot read individual pocket transactions');
SELECT is((SELECT count(*)::int FROM public.tuition_payments), 0, 'pure super_admin cannot read individual tuition payments');
SELECT throws_ok($$SELECT public.get_pocket_balance('00000000-0000-0000-0000-000000008831')$$, 'P0001', 'FORBIDDEN: pocket balance scope required', 'pure super_admin cannot read an individual pocket balance');
SELECT throws_ok($$SELECT public.record_pocket_transaction('00000000-0000-0000-0000-000000008831','deposit',100,'Tidak berwenang',NULL)$$, 'P0001', 'FORBIDDEN: pocket ledger requires pengurus', 'pure super_admin cannot record pocket transactions');

SELECT public.wave8_as('00000000-0000-0000-0000-000000008806');
SELECT is((SELECT count(*)::int FROM public.tuition_payments), 0, 'yayasan cannot read individual tuition rows');
SELECT is((SELECT payment_count FROM public.get_finance_month_summary('2026-11-01')), 1::bigint, 'yayasan can read an aggregate without student identifiers');

SELECT public.wave8_as('00000000-0000-0000-0000-000000008801');
SELECT throws_ok($$SELECT public.verify_tuition_payment((SELECT id FROM public.tuition_payments),'rejected',NULL,NULL)$$, 'P0001', 'TUITION_REJECTION_REASON_REQUIRED', 'rejection requires a reason');
SELECT throws_ok($$SELECT public.verify_tuition_payment((SELECT id FROM public.tuition_payments),'verified',NULL,NULL)$$, 'P0001', 'SELF_REVIEW_FORBIDDEN', 'payment submitter cannot verify their own submission');
SELECT public.wave8_as('00000000-0000-0000-0000-000000008807');
SELECT throws_ok($$SELECT public.verify_tuition_payment((SELECT id FROM public.tuition_payments),'rejected',NULL,NULL)$$, 'P0001', 'TUITION_REJECTION_REASON_REQUIRED', 'reviewer must provide a rejection reason');
SELECT lives_ok($$SELECT public.verify_tuition_payment((SELECT id FROM public.tuition_payments),'verified',NULL,NULL)$$, 'another pengurus can verify the payment');
SELECT is((SELECT status FROM public.tuition_payments), 'verified', 'verified status is persisted');
RESET ROLE;
SELECT ok(EXISTS (SELECT 1 FROM public.audit_logs WHERE event_name IN ('finance.pocket_transaction_recorded','finance.tuition_submitted','finance.tuition_verified')), 'finance commands append audit records');

SELECT * FROM finish();
ROLLBACK;