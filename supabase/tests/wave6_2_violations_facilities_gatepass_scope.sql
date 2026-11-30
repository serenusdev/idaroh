BEGIN;
SELECT no_plan();

INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  ('00000000-0000-0000-0000-000000001101', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w62-p1@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000001102', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w62-ko-a@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000001103', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w62-ko-b@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000001104', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w62-sa@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000001105', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'w62-student-a@example.test', 'not-a-password', now(), '{}'::jsonb, '{}'::jsonb, now(), now());

INSERT INTO public.profiles(id, email, full_name, status, member_type)
VALUES
  ('00000000-0000-0000-0000-000000001101', 'w62-p1@example.test', 'Pengurus Wave 6', 'active', 'pengurus'),
  ('00000000-0000-0000-0000-000000001102', 'w62-ko-a@example.test', 'Koordinator Tim A', 'active', 'pengurus'),
  ('00000000-0000-0000-0000-000000001103', 'w62-ko-b@example.test', 'Koordinator Tim B', 'active', 'pengurus'),
  ('00000000-0000-0000-0000-000000001104', 'w62-sa@example.test', 'Super Admin Teknis', 'active', 'pengurus'),
  ('00000000-0000-0000-0000-000000001105', 'w62-student-a@example.test', 'Santri Wave 6', 'active', 'santri');
INSERT INTO public.user_roles(user_id, role_id)
VALUES
  ('00000000-0000-0000-0000-000000001101', (SELECT id FROM public.roles WHERE key = 'pengurus')),
  ('00000000-0000-0000-0000-000000001102', (SELECT id FROM public.roles WHERE key = 'koordinator')),
  ('00000000-0000-0000-0000-000000001103', (SELECT id FROM public.roles WHERE key = 'koordinator')),
  ('00000000-0000-0000-0000-000000001104', (SELECT id FROM public.roles WHERE key = 'super_admin')),
  ('00000000-0000-0000-0000-000000001105', (SELECT id FROM public.roles WHERE key = 'santri'));

INSERT INTO public.teams(id, name, slug, status)
VALUES
  ('00000000-0000-0000-0000-000000001121', 'W62 Tim A', 'w62-team-a', 'active'),
  ('00000000-0000-0000-0000-000000001122', 'W62 Tim B', 'w62-team-b', 'active');
INSERT INTO public.team_members(team_id, user_id, team_role)
VALUES
  ('00000000-0000-0000-0000-000000001121', '00000000-0000-0000-0000-000000001102', 'coordinator'),
  ('00000000-0000-0000-0000-000000001122', '00000000-0000-0000-0000-000000001103', 'coordinator');
UPDATE public.students
SET id = '00000000-0000-0000-0000-000000001131', full_name = 'Santri Wave A', is_active = true
WHERE profile_id = '00000000-0000-0000-0000-000000001105';
INSERT INTO public.students(id, nis, full_name, profile_id, is_active)
VALUES
  ('00000000-0000-0000-0000-000000001132', 'W62-NIS-B', 'Santri Wave B', NULL, true);
INSERT INTO public.student_team_assignments(student_id, team_id, assigned_by)
VALUES
  ('00000000-0000-0000-0000-000000001131', '00000000-0000-0000-0000-000000001121', '00000000-0000-0000-0000-000000001101'),
  ('00000000-0000-0000-0000-000000001132', '00000000-0000-0000-0000-000000001122', '00000000-0000-0000-0000-000000001101');
INSERT INTO public.facility_assets(id, asset_name, asset_category, location, team_id, quantity, created_by)
VALUES ('00000000-0000-0000-0000-000000001150', 'Pompa Air A', 'air', 'Blok A', '00000000-0000-0000-0000-000000001121', 1, '00000000-0000-0000-0000-000000001101');
INSERT INTO public.gate_passes(id, student_id, reason, destination, created_at, due_back_at, status, qr_token, created_by, out_at)
VALUES ('00000000-0000-0000-0000-000000001160', '00000000-0000-0000-0000-000000001131', 'Keperluan keluarga', 'Rumah', now() - interval '3 hours', now() - interval '1 hour', 'out', 'w62-late-token', '00000000-0000-0000-0000-000000001102', now() - interval '2 hours');

CREATE FUNCTION public.wave62_as(p_user uuid) RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user::text, 'role', 'authenticated')::text, true);
END;
$$;

SELECT has_table('public', 'student_violations', 'student violations table exists');
SELECT has_table('public', 'facility_assets', 'facility assets table exists');
SELECT has_table('public', 'facility_tickets', 'facility tickets table exists');
SELECT policies_are('public', 'student_violations', ARRAY['student_violations_read_scope','wali_santri_internal_deny']);
SELECT policies_are('public', 'facility_assets', ARRAY['facility_assets_read_scope','wali_santri_internal_deny']);
SELECT policies_are('public', 'facility_tickets', ARRAY['facility_tickets_read_scope','wali_santri_internal_deny']);
SELECT policies_are('public', 'gate_passes', ARRAY['gate_passes_read_scoped','wali_santri_internal_deny']);
SELECT ok(NOT has_table_privilege('authenticated', 'public.student_violations', 'INSERT'), 'direct violation insert is revoked');
SELECT ok(NOT has_table_privilege('authenticated', 'public.facility_tickets', 'UPDATE'), 'direct ticket update is revoked');
SELECT has_function('public', 'create_student_violation', ARRAY['uuid', 'text', 'text', 'text', 'uuid']);
SELECT has_function('public', 'create_facility_ticket', ARRAY['text', 'text', 'text', 'text', 'text', 'uuid', 'uuid', 'uuid']);
SELECT has_function('public', 'request_gate_pass', ARRAY['uuid', 'text', 'text', 'timestamptz']);
SELECT has_function('public', 'scan_gate_pass', ARRAY['text', 'text']);
SELECT ok(NOT has_function_privilege('anon', 'public.create_student_violation(uuid,text,text,text,uuid)', 'EXECUTE'), 'anon cannot write violations');
SELECT ok(NOT has_function_privilege('anon', 'public.create_facility_ticket(text,text,text,text,text,uuid,uuid,uuid)', 'EXECUTE'), 'anon cannot write facility tickets');

SET LOCAL ROLE authenticated;
SELECT public.wave62_as('00000000-0000-0000-0000-000000001102');
SELECT is((SELECT count(*)::int FROM public.students WHERE id IN ('00000000-0000-0000-0000-000000001131', '00000000-0000-0000-0000-000000001132')), 1, 'coordinator roster is assignment scoped');
SELECT lives_ok($$INSERT INTO public.stored_files(id,gdrive_file_id,folder_category,original_name,mime_type,byte_size,visibility,owner_profile_id,related_student_id) VALUES ('00000000-0000-0000-0000-000000001171','w62-viol-proof','violations','w62-proof.jpg','image/jpeg',1,'private_sensitive','00000000-0000-0000-0000-000000001102','00000000-0000-0000-0000-000000001131')$$, 'coordinator can attach own private team-scoped violation evidence metadata');
SELECT lives_ok($$INSERT INTO public.stored_files(id,gdrive_file_id,folder_category,original_name,mime_type,byte_size,visibility,owner_profile_id,related_team_id) VALUES ('00000000-0000-0000-0000-000000001172','w62-facility-proof','facilities','w62-facility-proof.jpg','image/jpeg',1,'private_sensitive','00000000-0000-0000-0000-000000001102','00000000-0000-0000-0000-000000001121')$$, 'coordinator can attach own private facility evidence metadata');
SELECT lives_ok($$SELECT public.create_student_violation('00000000-0000-0000-0000-000000001131','Kebersihan','ringan','Catatan pembinaan untuk area kamar.','00000000-0000-0000-0000-000000001171')$$, 'coordinator can report violation in assigned team');
SELECT is((SELECT count(*)::int FROM public.student_violations WHERE student_id='00000000-0000-0000-0000-000000001131'), 1, 'coordinator reads assigned violation');
SELECT is((SELECT severity_points FROM public.student_violations WHERE student_id='00000000-0000-0000-0000-000000001131'), 1, 'database derives violation points from the severity');
SELECT is((SELECT count(*)::int FROM public.stored_files WHERE id='00000000-0000-0000-0000-000000001171'), 1, 'coordinator reads own team evidence');
SELECT lives_ok($$SELECT public.create_facility_ticket('Pompa tidak berfungsi','Pompa berhenti dan air tidak mengalir.','Blok A','repair','high','00000000-0000-0000-0000-000000001121','00000000-0000-0000-0000-000000001150','00000000-0000-0000-0000-000000001172')$$, 'coordinator can create repair ticket in assigned team');
SELECT is((SELECT count(*)::int FROM public.facility_tickets), 1, 'coordinator reads own team facility ticket');
SELECT throws_ok($$SELECT public.create_facility_ticket('Pompa lintas tim','Permintaan lintas scope ditolak.','Blok B','repair','high','00000000-0000-0000-0000-000000001122','00000000-0000-0000-0000-000000001150',NULL)$$, 'P0001', 'FORBIDDEN: facility team scope required', 'coordinator cannot create ticket for another team');
SELECT throws_ok($$SELECT public.update_facility_ticket((SELECT id FROM public.facility_tickets WHERE reported_by='00000000-0000-0000-0000-000000001102'),'resolved','Perbaikan selesai')$$, 'P0001', 'SELF_REVIEW_FORBIDDEN', 'ticket reporter cannot close their own ticket');
SELECT throws_ok($$SELECT public.create_student_violation('00000000-0000-0000-0000-000000001132','Kebersihan','ringan','Catatan lintas tim ditolak.',NULL)$$, 'P0001', 'FORBIDDEN: student team scope required', 'coordinator cannot report violation outside team');
SELECT lives_ok($$SELECT public.request_gate_pass('00000000-0000-0000-0000-000000001131','Keperluan keluarga','Rumah',now() + interval '1 day')$$, 'coordinator can request pass for an assigned student');
SELECT throws_ok($$SELECT public.request_gate_pass('00000000-0000-0000-0000-000000001132','Keperluan keluarga','Rumah',now() + interval '1 day')$$, 'P0001', 'FORBIDDEN: student team scope required', 'coordinator cannot request pass outside assigned team');
SELECT throws_ok($$SELECT public.approve_gate_pass_v2((SELECT id FROM public.gate_passes WHERE student_id='00000000-0000-0000-0000-000000001131' AND status='pending' AND created_by='00000000-0000-0000-0000-000000001102'),true,NULL)$$, 'P0001', 'SELF_REVIEW_FORBIDDEN', 'gate pass creator cannot approve their own request');
SELECT is((SELECT returned_late FROM public.scan_gate_pass('w62-late-token','back')), true, 'database scan marks late return from authoritative due-back time');

RESET ROLE;
SELECT public.wave62_as('00000000-0000-0000-0000-000000001103');
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::int FROM public.student_violations), 0, 'other coordinator cannot read violations outside their team');
SELECT is((SELECT count(*)::int FROM public.facility_tickets), 0, 'other coordinator cannot read tickets outside their team');
SELECT is((SELECT count(*)::int FROM public.stored_files WHERE id='00000000-0000-0000-0000-000000001171'), 0, 'other coordinator cannot read evidence outside their team');
SELECT is((SELECT count(*)::int FROM public.resolve_gate_pass_token('w62-late-token')), 0, 'other coordinator cannot resolve QR outside team');

SELECT public.wave62_as('00000000-0000-0000-0000-000000001104');
SELECT is((SELECT count(*)::int FROM public.student_violations), 0, 'super_admin-only cannot read violation records');
SELECT is((SELECT count(*)::int FROM public.facility_tickets), 0, 'super_admin-only cannot read facility tickets');
SELECT is((SELECT count(*)::int FROM public.gate_passes), 0, 'super_admin-only cannot read gate pass details');
SELECT is((SELECT count(*)::int FROM public.stored_files WHERE folder_category IN ('violations','facilities')), 0, 'super_admin-only cannot read private evidence metadata');
SELECT throws_ok($$SELECT public.create_student_violation('00000000-0000-0000-0000-000000001131','Kebersihan','ringan','Tidak memiliki izin.',NULL)$$, 'P0001', 'FORBIDDEN: student team scope required', 'super_admin-only cannot create a violation');
SELECT throws_ok($$SELECT public.create_facility_ticket('Tiket teknis','Tidak memiliki izin mengelola sarpras.','Kantor','procurement','normal',NULL,NULL,NULL)$$, 'P0001', 'FORBIDDEN: facility ticket permission required', 'super_admin-only cannot create a facility ticket');
SELECT throws_ok($$SELECT public.create_facility_asset('Lemari Arsip','furnitur','Kantor',NULL,1)$$, 'P0001', 'FORBIDDEN: inventory write requires pengurus', 'super_admin-only cannot add inventory');

SELECT public.wave62_as('00000000-0000-0000-0000-000000001102');
SELECT throws_ok($$SELECT public.update_student_violation((SELECT id FROM public.student_violations WHERE student_id='00000000-0000-0000-0000-000000001131'),'resolved','Pembinaan selesai')$$, 'P0001', 'SELF_REVIEW_FORBIDDEN', 'violation reporter cannot resolve their own report');
SELECT public.wave62_as('00000000-0000-0000-0000-000000001101');
SELECT lives_ok($$SELECT public.update_student_violation((SELECT id FROM public.student_violations WHERE student_id='00000000-0000-0000-0000-000000001131'),'resolved','Pembinaan selesai oleh pengurus lain')$$, 'a different pengurus can resolve the reported violation');
SELECT lives_ok($$SELECT public.update_facility_ticket((SELECT id FROM public.facility_tickets WHERE reported_by='00000000-0000-0000-0000-000000001102'),'resolved','Perbaikan selesai dan telah dicek.')$$, 'pengurus can close a team facility ticket');
SELECT lives_ok($$SELECT public.create_facility_asset('Lemari Arsip','furnitur','Kantor','00000000-0000-0000-0000-000000001121',2)$$, 'pengurus can add an inventory asset');
SELECT is((SELECT status FROM public.approve_gate_pass_v2((SELECT id FROM public.gate_passes WHERE student_id='00000000-0000-0000-0000-000000001131' AND status='pending' AND created_by='00000000-0000-0000-0000-000000001102'),true,NULL)), 'approved', 'pengurus can approve a pass after a separate requester');
RESET ROLE;
SELECT ok(EXISTS (SELECT 1 FROM public.audit_logs WHERE event_name = 'facility.ticket_created' AND actor_id = '00000000-0000-0000-0000-000000001102' AND actor_name = 'Koordinator Tim A'), 'facility ticket audit records actor name');
RESET ROLE;
SELECT ok(EXISTS (SELECT 1 FROM public.audit_logs WHERE event_name = 'student.violation_reported' AND actor_id = '00000000-0000-0000-0000-000000001102' AND actor_name = 'Koordinator Tim A'), 'violation audit records actor name');

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;