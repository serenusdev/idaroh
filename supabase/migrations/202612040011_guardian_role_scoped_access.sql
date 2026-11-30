BEGIN;

INSERT INTO public.roles(key, name, description, is_system)
VALUES ('wali_santri', 'Wali Santri', 'Akses baca terbatas ke data anak yang tertaut', true)
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION app.is_active_member()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, app, pg_temp
STABLE
AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.status = 'active')
    AND NOT EXISTS (
      SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.user_id = auth.uid() AND ur.revoked_at IS NULL AND r.key = 'wali_santri'
    );
$$;

CREATE OR REPLACE FUNCTION app.is_active_guardian()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, app, pg_temp
STABLE
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.status = 'active')
    AND EXISTS (
      SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.user_id = auth.uid() AND ur.revoked_at IS NULL AND r.key = 'wali_santri'
    );
$$;

GRANT EXECUTE ON FUNCTION app.is_active_member() TO authenticated, service_role;
REVOKE ALL ON FUNCTION app.is_active_guardian() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION app.is_active_guardian() TO authenticated, service_role;

DO $$
DECLARE v_relation record;
BEGIN
  FOR v_relation IN
    SELECT n.nspname, c.relname
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind IN ('r', 'p') AND c.relrowsecurity
      AND n.nspname IN ('public', 'audit')
      AND NOT (n.nspname = 'public' AND c.relname IN (
        'students', 'academic_terms', 'report_cards', 'student_pocket_ledger', 'tuition_payments', 'stored_files'
      ))
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS wali_santri_internal_deny ON %I.%I', v_relation.nspname, v_relation.relname);
    EXECUTE format(
      'CREATE POLICY wali_santri_internal_deny ON %I.%I AS RESTRICTIVE FOR ALL TO authenticated USING (NOT app.has_any_role(''wali_santri'')) WITH CHECK (NOT app.has_any_role(''wali_santri''))',
      v_relation.nspname, v_relation.relname
    );
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION app.enforce_wali_role_exclusivity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, public, pg_temp
AS $$
DECLARE v_new_role_key text;
BEGIN
  IF NEW.revoked_at IS NOT NULL THEN RETURN NEW; END IF;
  PERFORM 1 FROM public.profiles WHERE id = NEW.user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'USER_PROFILE_NOT_FOUND'; END IF;
  SELECT key INTO v_new_role_key FROM public.roles WHERE id = NEW.role_id;
  IF v_new_role_key IS NULL THEN RAISE EXCEPTION 'ROLE_NOT_FOUND'; END IF;

  IF v_new_role_key = 'wali_santri' AND EXISTS (
    SELECT 1 FROM public.user_roles ur WHERE ur.user_id = NEW.user_id AND ur.revoked_at IS NULL AND ur.id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'WALI_ROLE_MUST_BE_STANDALONE';
  END IF;
  IF v_new_role_key <> 'wali_santri' AND EXISTS (
    SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = NEW.user_id AND ur.revoked_at IS NULL AND ur.id <> NEW.id AND r.key = 'wali_santri'
  ) THEN
    RAISE EXCEPTION 'WALI_ROLE_MUST_BE_STANDALONE';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_wali_role_exclusivity ON public.user_roles;
CREATE TRIGGER trg_wali_role_exclusivity
  BEFORE INSERT OR UPDATE OF role_id, revoked_at ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION app.enforce_wali_role_exclusivity();

DROP POLICY IF EXISTS students_operational_select ON public.students;
CREATE POLICY students_operational_select ON public.students FOR SELECT TO authenticated
  USING (
    (app.is_active_member() AND (app.can_access_student_operational_data(id) OR profile_id = auth.uid()))
    OR (app.is_active_guardian() AND guardian_profile_id = auth.uid())
  );

DROP POLICY IF EXISTS academic_terms_guardian_published_read ON public.academic_terms;
CREATE POLICY academic_terms_guardian_published_read ON public.academic_terms FOR SELECT TO authenticated
  USING (
    app.is_active_guardian() AND EXISTS (
      SELECT 1 FROM public.report_cards rc
      JOIN public.students s ON s.id = rc.student_id
      WHERE rc.term_id = academic_terms.id AND rc.status = 'published'
        AND s.guardian_profile_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS report_cards_guardian_published ON public.report_cards;
CREATE POLICY report_cards_guardian_published ON public.report_cards FOR SELECT TO authenticated
  USING (
    app.is_active_guardian() AND status = 'published' AND EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = report_cards.student_id AND s.guardian_profile_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS student_pocket_ledger_read_scope ON public.student_pocket_ledger;
CREATE POLICY student_pocket_ledger_read_scope ON public.student_pocket_ledger FOR SELECT TO authenticated
  USING (
    (app.is_active_member() AND (
      app.has_any_role('pengurus')
      OR (app.has_any_role('santri') AND EXISTS (
        SELECT 1 FROM public.students s WHERE s.id = student_pocket_ledger.student_id AND s.profile_id = auth.uid()
      ))
    )) OR (app.is_active_guardian() AND EXISTS (
      SELECT 1 FROM public.students s WHERE s.id = student_pocket_ledger.student_id AND s.guardian_profile_id = auth.uid()
    ))
  );

DROP POLICY IF EXISTS tuition_payments_read_scope ON public.tuition_payments;
CREATE POLICY tuition_payments_read_scope ON public.tuition_payments FOR SELECT TO authenticated
  USING (
    (app.is_active_member() AND (
      app.has_any_role('pengurus')
      OR (app.has_any_role('santri') AND EXISTS (
        SELECT 1 FROM public.students s WHERE s.id = tuition_payments.student_id AND s.profile_id = auth.uid()
      ))
    )) OR (app.is_active_guardian() AND EXISTS (
      SELECT 1 FROM public.students s WHERE s.id = tuition_payments.student_id AND s.guardian_profile_id = auth.uid()
    ))
  );

DROP POLICY IF EXISTS stored_files_select ON public.stored_files;
CREATE POLICY stored_files_select ON public.stored_files FOR SELECT TO authenticated
  USING (
    (app.is_active_member() AND (
      visibility = 'public_cached'
      OR owner_profile_id = auth.uid()
      OR app.has_any_role('pengurus')
      OR (related_student_id IS NOT NULL AND app.can_access_student_operational_data(related_student_id))
      OR (related_team_id IS NOT NULL AND app.is_active_team_coordinator(related_team_id))
      OR (
        app.has_any_role('yayasan') AND folder_category = 'rapor' AND (
          (mime_type = 'application/zip' AND EXISTS (
            SELECT 1 FROM public.batch_jobs bj WHERE bj.archive_file_id = stored_files.id
              AND bj.job_type = 'REPORT_CARD_BATCH_PDF' AND bj.status = 'completed'
          ))
          OR (mime_type = 'application/pdf' AND EXISTS (
            SELECT 1 FROM public.report_cards rc WHERE rc.id = stored_files.related_report_card_id
              AND rc.student_id = stored_files.related_student_id AND rc.status = 'published'
          ))
        )
      )
    )) OR (app.is_active_guardian() AND (
      (folder_category = 'rapor' AND mime_type = 'application/pdf' AND EXISTS (
        SELECT 1 FROM public.report_cards rc JOIN public.students s ON s.id = rc.student_id
        WHERE rc.id = stored_files.related_report_card_id AND rc.student_id = stored_files.related_student_id
          AND rc.status = 'published' AND s.guardian_profile_id = auth.uid()
      ))
      OR (folder_category = 'finance' AND visibility = 'private_sensitive' AND EXISTS (
        SELECT 1 FROM public.tuition_payments tp JOIN public.students s ON s.id = tp.student_id
        WHERE s.guardian_profile_id = auth.uid()
          AND (tp.proof_file_id = stored_files.id OR tp.receipt_file_id = stored_files.id)
      ))
    ))
  );

DROP POLICY IF EXISTS stored_files_insert ON public.stored_files;
CREATE POLICY stored_files_insert ON public.stored_files FOR INSERT TO authenticated
  WITH CHECK (
    app.is_active_member() AND (
      app.has_any_role('pengurus')
      OR (
        app.has_any_role('koordinator') AND owner_profile_id = auth.uid()
        AND (related_student_id IS NULL OR app.can_access_student_operational_data(related_student_id))
        AND (related_team_id IS NULL OR app.is_active_team_coordinator(related_team_id))
        AND (folder_category <> 'violations' OR related_student_id IS NOT NULL)
        AND (folder_category <> 'facilities' OR related_team_id IS NOT NULL)
        AND (related_report_card_id IS NULL OR EXISTS (
          SELECT 1 FROM public.report_cards rc WHERE rc.id = related_report_card_id
            AND rc.student_id = related_student_id AND rc.status = 'published'
            AND app.can_access_student_operational_data(rc.student_id)
        ))
      )
      OR (folder_category = 'avatars' AND owner_profile_id = auth.uid() AND visibility = 'public_cached')
    )
  );

CREATE OR REPLACE FUNCTION public.submit_tuition_payment(
  p_student_id uuid,
  p_billing_month date,
  p_amount numeric,
  p_proof_file_id uuid DEFAULT NULL
) RETURNS public.tuition_payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_student public.students%ROWTYPE;
  v_month date;
  v_row public.tuition_payments;
  v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = v_uid AND p.status = 'active') THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT app.has_any_role('pengurus') THEN RAISE EXCEPTION 'FORBIDDEN: tuition submission requires pengurus'; END IF;
  IF p_billing_month IS NULL OR p_amount IS NULL OR p_amount <= 0 OR round(p_amount, 2) <> p_amount THEN
    RAISE EXCEPTION 'INVALID_TUITION_PAYMENT';
  END IF;
  SELECT * INTO v_student FROM public.students WHERE id = p_student_id AND is_active FOR UPDATE;
  IF v_student.id IS NULL THEN RAISE EXCEPTION 'STUDENT_NOT_FOUND'; END IF;
  IF p_proof_file_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.stored_files sf WHERE sf.id = p_proof_file_id
      AND sf.folder_category = 'finance' AND sf.visibility = 'private_sensitive'
      AND sf.owner_profile_id = v_uid AND sf.related_student_id = p_student_id
  ) THEN RAISE EXCEPTION 'FINANCE_PROOF_NOT_ALLOWED'; END IF;

  v_month := date_trunc('month', p_billing_month)::date;
  INSERT INTO public.tuition_payments(student_id, billing_month, amount, proof_file_id, submitted_by)
  VALUES (p_student_id, v_month, p_amount, p_proof_file_id, v_uid)
  ON CONFLICT (student_id, billing_month) DO UPDATE SET
    amount = EXCLUDED.amount,
    proof_file_id = EXCLUDED.proof_file_id,
    status = 'pending',
    verified_by = NULL,
    verified_at = NULL,
    receipt_file_id = NULL,
    rejection_reason = NULL,
    submitted_by = EXCLUDED.submitted_by
  WHERE public.tuition_payments.status <> 'verified'
  RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'TUITION_ALREADY_VERIFIED'; END IF;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('finance.tuition_submitted', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'),
    v_row.id::text, 'tuition_payment', 'Pembayaran syahriyah diajukan',
    jsonb_build_object('student_id', p_student_id, 'billing_month', v_month, 'amount', p_amount, 'proof_attached', p_proof_file_id IS NOT NULL));
  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_pocket_balance(p_student_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, public, pg_temp
AS $$
DECLARE v_uid uuid := auth.uid(); v_balance numeric(14, 2); v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = v_uid AND p.status = 'active') THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT (
    (app.is_active_member() AND (app.has_any_role('pengurus') OR (app.has_any_role('santri') AND EXISTS (
      SELECT 1 FROM public.students s WHERE s.id = p_student_id AND s.profile_id = v_uid
    ))))
    OR (app.is_active_guardian() AND EXISTS (
      SELECT 1 FROM public.students s WHERE s.id = p_student_id AND s.guardian_profile_id = v_uid
    ))
  ) THEN RAISE EXCEPTION 'FORBIDDEN: pocket balance scope required'; END IF;
  SELECT COALESCE(sum(CASE WHEN tx_type = 'withdrawal' THEN -amount ELSE amount END), 0)
    INTO v_balance FROM public.student_pocket_ledger WHERE student_id = p_student_id;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('finance.pocket_balance_viewed', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengguna'),
    p_student_id::text, 'student_pocket_ledger', 'Saldo uang saku dibuka', jsonb_build_object('student_id', p_student_id));
  RETURN v_balance;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_guardian_portal_summary(p_student_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, public, pg_temp
AS $$
DECLARE v_uid uuid := auth.uid(); v_student public.students%ROWTYPE; v_result jsonb; v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_guardian() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO v_student FROM public.students
  WHERE id = p_student_id AND guardian_profile_id = v_uid AND is_active;
  IF v_student.id IS NULL THEN RAISE EXCEPTION 'FORBIDDEN: guardian relationship required'; END IF;

  SELECT jsonb_build_object(
    'mutabaah', COALESCE((SELECT jsonb_agg(jsonb_build_object('log_date', x.log_date, 'checklist', x.checklist) ORDER BY x.log_date DESC)
      FROM (SELECT log_date, checklist FROM public.mutabaah_logs WHERE student_id = p_student_id ORDER BY log_date DESC LIMIT 7) x), '[]'::jsonb),
    'halaqah', COALESCE((SELECT jsonb_agg(jsonb_build_object('session_date', x.session_date, 'entry_type', x.entry_type,
      'surah_name', x.surah_name, 'ayah_from', x.ayah_from, 'ayah_to', x.ayah_to, 'quality_grade', x.quality_grade)
      ORDER BY x.session_date DESC, x.created_at DESC)
      FROM (SELECT session_date, entry_type, surah_name, ayah_from, ayah_to, quality_grade, created_at
        FROM public.halaqah_logs WHERE student_id = p_student_id ORDER BY session_date DESC, created_at DESC LIMIT 10) x), '[]'::jsonb),
    'gate_passes', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'reason', x.reason, 'destination', x.destination,
      'due_back_at', x.due_back_at, 'actual_back_at', x.actual_back_at, 'status', x.status, 'created_at', x.created_at, 'out_at', x.out_at)
      ORDER BY x.created_at DESC)
      FROM (SELECT id, reason, destination, due_back_at, actual_back_at, status, created_at, out_at
        FROM public.gate_passes WHERE student_id = p_student_id ORDER BY created_at DESC LIMIT 10) x), '[]'::jsonb),
    'health', COALESCE((SELECT jsonb_agg(jsonb_build_object('care_status', x.care_status, 'created_at', x.created_at) ORDER BY x.created_at DESC)
      FROM (SELECT care_status, created_at FROM public.student_health_logs WHERE student_id = p_student_id ORDER BY created_at DESC LIMIT 5) x), '[]'::jsonb),
    'report_cards', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'term_name', x.term_name, 'published_at', x.published_at,
      'pdf_file_id', x.pdf_file_id) ORDER BY x.published_at DESC NULLS LAST)
      FROM (SELECT rc.id, at.name AS term_name, rc.published_at,
        (SELECT sf.id FROM public.stored_files sf WHERE sf.related_report_card_id = rc.id
          AND sf.related_student_id = p_student_id AND sf.folder_category = 'rapor' AND sf.mime_type = 'application/pdf'
          ORDER BY sf.created_at DESC LIMIT 1) AS pdf_file_id
        FROM public.report_cards rc JOIN public.academic_terms at ON at.id = rc.term_id
        WHERE rc.student_id = p_student_id AND rc.status = 'published') x), '[]'::jsonb)
  ) INTO v_result;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('guardian.portal_viewed', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Wali'), p_student_id::text,
    'student', 'Portal wali dibuka', jsonb_build_object('student_id', p_student_id));
  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_tuition_payment(uuid, date, numeric, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_pocket_balance(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_guardian_portal_summary(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_tuition_payment(uuid, date, numeric, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_pocket_balance(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_guardian_portal_summary(uuid) TO authenticated;

COMMIT;
NOTIFY pgrst, 'reload schema';