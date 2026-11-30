BEGIN;

ALTER TABLE public.stored_files DROP CONSTRAINT IF EXISTS stored_files_folder_category_check;
ALTER TABLE public.stored_files
  ADD CONSTRAINT stored_files_folder_category_check
  CHECK (folder_category IN ('avatars', 'reports', 'resources', 'raw-imports', 'rapor', 'backups', 'violations', 'facilities', 'health', 'finance'));

CREATE TABLE IF NOT EXISTS public.student_pocket_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  tx_type text NOT NULL CHECK (tx_type IN ('deposit', 'withdrawal', 'adjustment')),
  amount numeric(14, 2) NOT NULL CHECK (amount > 0),
  balance_after numeric(14, 2) NOT NULL CHECK (balance_after >= 0),
  note text NOT NULL DEFAULT '',
  proof_file_id uuid REFERENCES public.stored_files(id) ON DELETE SET NULL,
  recorded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS student_pocket_ledger_student_created_idx
  ON public.student_pocket_ledger(student_id, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS public.tuition_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  billing_month date NOT NULL CHECK (EXTRACT(DAY FROM billing_month) = 1),
  amount numeric(14, 2) NOT NULL CHECK (amount > 0),
  proof_file_id uuid REFERENCES public.stored_files(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
  verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at timestamptz,
  receipt_file_id uuid REFERENCES public.stored_files(id) ON DELETE SET NULL,
  rejection_reason text,
  submitted_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, billing_month),
  CHECK ((status = 'pending' AND verified_by IS NULL AND verified_at IS NULL AND rejection_reason IS NULL)
    OR (status = 'verified' AND verified_by IS NOT NULL AND verified_at IS NOT NULL AND rejection_reason IS NULL)
    OR (status = 'rejected' AND verified_by IS NOT NULL AND verified_at IS NOT NULL AND NULLIF(btrim(rejection_reason), '') IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS tuition_payments_month_status_idx
  ON public.tuition_payments(billing_month, status, created_at DESC);
CREATE INDEX IF NOT EXISTS tuition_payments_student_month_idx
  ON public.tuition_payments(student_id, billing_month DESC);

ALTER TABLE public.student_pocket_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tuition_payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_pocket_ledger, public.tuition_payments FROM PUBLIC, anon;
GRANT SELECT ON public.student_pocket_ledger, public.tuition_payments TO authenticated;
GRANT ALL ON public.student_pocket_ledger, public.tuition_payments TO service_role;
REVOKE INSERT, UPDATE, DELETE ON public.student_pocket_ledger, public.tuition_payments FROM authenticated;

DROP POLICY IF EXISTS student_pocket_ledger_read_scope ON public.student_pocket_ledger;
CREATE POLICY student_pocket_ledger_read_scope ON public.student_pocket_ledger FOR SELECT TO authenticated
  USING (
    app.is_active_member() AND (
      app.has_any_role('pengurus')
      OR (app.has_any_role('santri') AND EXISTS (
        SELECT 1 FROM public.students s WHERE s.id = student_pocket_ledger.student_id AND s.profile_id = auth.uid()
      ))
      OR EXISTS (
        SELECT 1 FROM public.students s WHERE s.id = student_pocket_ledger.student_id AND s.guardian_profile_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS tuition_payments_read_scope ON public.tuition_payments;
CREATE POLICY tuition_payments_read_scope ON public.tuition_payments FOR SELECT TO authenticated
  USING (
    app.is_active_member() AND (
      app.has_any_role('pengurus')
      OR (app.has_any_role('santri') AND EXISTS (
        SELECT 1 FROM public.students s WHERE s.id = tuition_payments.student_id AND s.profile_id = auth.uid()
      ))
      OR EXISTS (
        SELECT 1 FROM public.students s WHERE s.id = tuition_payments.student_id AND s.guardian_profile_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS stored_files_select ON public.stored_files;
CREATE POLICY stored_files_select ON public.stored_files FOR SELECT TO authenticated
  USING (
    app.is_active_member() AND (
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
      OR EXISTS (
        SELECT 1 FROM public.report_cards rc JOIN public.students s ON s.id = rc.student_id
        WHERE rc.id = stored_files.related_report_card_id AND rc.student_id = stored_files.related_student_id
          AND rc.status = 'published' AND s.guardian_profile_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.tuition_payments tp JOIN public.students s ON s.id = tp.student_id
        WHERE s.guardian_profile_id = auth.uid()
          AND (tp.proof_file_id = stored_files.id OR tp.receipt_file_id = stored_files.id)
      )
    )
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
      OR (
        folder_category = 'finance' AND visibility = 'private_sensitive'
        AND owner_profile_id = auth.uid() AND related_student_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.students s WHERE s.id = related_student_id AND s.guardian_profile_id = auth.uid()
        )
      )
    )
  );

CREATE OR REPLACE FUNCTION public.record_pocket_transaction(
  p_student_id uuid,
  p_tx_type text,
  p_amount numeric,
  p_note text,
  p_proof_file_id uuid DEFAULT NULL
) RETURNS public.student_pocket_ledger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_student public.students%ROWTYPE;
  v_balance numeric(14, 2);
  v_next_balance numeric(14, 2);
  v_row public.student_pocket_ledger;
  v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT app.has_any_role('pengurus') THEN RAISE EXCEPTION 'FORBIDDEN: pocket ledger requires pengurus'; END IF;
  IF p_tx_type IS NULL OR p_tx_type NOT IN ('deposit', 'withdrawal', 'adjustment')
    OR p_amount IS NULL OR p_amount <= 0 OR round(p_amount, 2) <> p_amount
    OR char_length(COALESCE(p_note, '')) > 500 THEN
    RAISE EXCEPTION 'INVALID_POCKET_TRANSACTION';
  END IF;

  SELECT * INTO v_student FROM public.students WHERE id = p_student_id AND is_active FOR UPDATE;
  IF v_student.id IS NULL THEN RAISE EXCEPTION 'STUDENT_NOT_FOUND'; END IF;
  IF p_proof_file_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.stored_files sf WHERE sf.id = p_proof_file_id
      AND sf.folder_category = 'finance' AND sf.visibility = 'private_sensitive'
      AND sf.owner_profile_id = v_uid AND sf.related_student_id = p_student_id
  ) THEN RAISE EXCEPTION 'FINANCE_PROOF_NOT_ALLOWED'; END IF;

  SELECT COALESCE(sum(CASE WHEN tx_type = 'withdrawal' THEN -amount ELSE amount END), 0)
    INTO v_balance FROM public.student_pocket_ledger WHERE student_id = p_student_id;
  v_next_balance := CASE WHEN p_tx_type = 'withdrawal' THEN v_balance - p_amount ELSE v_balance + p_amount END;
  IF v_next_balance < 0 THEN RAISE EXCEPTION 'INSUFFICIENT_POCKET_BALANCE'; END IF;

  INSERT INTO public.student_pocket_ledger(student_id, tx_type, amount, balance_after, note, proof_file_id, recorded_by)
  VALUES (p_student_id, p_tx_type, p_amount, v_next_balance, btrim(COALESCE(p_note, '')), p_proof_file_id, v_uid)
  RETURNING * INTO v_row;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('finance.pocket_transaction_recorded', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'),
    v_row.id::text, 'student_pocket_ledger', 'Mutasi uang saku dicatat',
    jsonb_build_object('student_id', p_student_id, 'tx_type', p_tx_type, 'amount', p_amount, 'balance_after', v_next_balance, 'proof_attached', p_proof_file_id IS NOT NULL));
  RETURN v_row;
END;
$$;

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
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF p_billing_month IS NULL OR p_amount IS NULL OR p_amount <= 0 OR round(p_amount, 2) <> p_amount THEN
    RAISE EXCEPTION 'INVALID_TUITION_PAYMENT';
  END IF;
  SELECT * INTO v_student FROM public.students WHERE id = p_student_id AND is_active FOR UPDATE;
  IF v_student.id IS NULL THEN RAISE EXCEPTION 'STUDENT_NOT_FOUND'; END IF;
  IF NOT app.has_any_role('pengurus') AND v_student.guardian_profile_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'FORBIDDEN: guardian relationship required';
  END IF;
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
  VALUES ('finance.tuition_submitted', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengguna'),
    v_row.id::text, 'tuition_payment', 'Pembayaran syahriyah diajukan',
    jsonb_build_object('student_id', p_student_id, 'billing_month', v_month, 'amount', p_amount, 'proof_attached', p_proof_file_id IS NOT NULL));
  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_tuition_payment(
  p_payment_id uuid,
  p_decision text,
  p_rejection_reason text DEFAULT NULL,
  p_receipt_file_id uuid DEFAULT NULL
) RETURNS public.tuition_payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.tuition_payments;
  v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT app.has_any_role('pengurus') THEN RAISE EXCEPTION 'FORBIDDEN: tuition verification requires pengurus'; END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('verified', 'rejected') THEN RAISE EXCEPTION 'INVALID_TUITION_DECISION'; END IF;
  IF p_decision = 'rejected' AND char_length(btrim(COALESCE(p_rejection_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'TUITION_REJECTION_REASON_REQUIRED';
  END IF;

  SELECT * INTO v_row FROM public.tuition_payments WHERE id = p_payment_id FOR UPDATE;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'TUITION_PAYMENT_NOT_FOUND'; END IF;
  IF v_row.submitted_by = v_uid THEN RAISE EXCEPTION 'SELF_REVIEW_FORBIDDEN'; END IF;
  IF v_row.status = 'verified' THEN RAISE EXCEPTION 'TUITION_ALREADY_VERIFIED'; END IF;
  IF p_receipt_file_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.stored_files sf WHERE sf.id = p_receipt_file_id
      AND sf.folder_category = 'finance' AND sf.visibility = 'private_sensitive'
      AND sf.owner_profile_id = v_uid AND sf.related_student_id = v_row.student_id
      AND sf.mime_type = 'application/pdf'
  ) THEN RAISE EXCEPTION 'FINANCE_RECEIPT_NOT_ALLOWED'; END IF;
  IF p_decision = 'rejected' AND p_receipt_file_id IS NOT NULL THEN RAISE EXCEPTION 'REJECTED_PAYMENT_CANNOT_HAVE_RECEIPT'; END IF;

  UPDATE public.tuition_payments SET
    status = p_decision,
    verified_by = v_uid,
    verified_at = now(),
    receipt_file_id = CASE WHEN p_decision = 'verified' THEN p_receipt_file_id ELSE NULL END,
    rejection_reason = CASE WHEN p_decision = 'rejected' THEN btrim(p_rejection_reason) ELSE NULL END
  WHERE id = p_payment_id RETURNING * INTO v_row;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES (CASE WHEN p_decision = 'verified' THEN 'finance.tuition_verified' ELSE 'finance.tuition_rejected' END,
    v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'tuition_payment',
    CASE WHEN p_decision = 'verified' THEN 'Pembayaran syahriyah diverifikasi' ELSE 'Pembayaran syahriyah ditolak' END,
    jsonb_build_object('student_id', v_row.student_id, 'billing_month', v_row.billing_month, 'amount', v_row.amount, 'receipt_attached', v_row.receipt_file_id IS NOT NULL));
  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_finance_month_summary(p_billing_month date)
RETURNS TABLE(billing_month date, payment_count bigint, total_amount numeric, pending_count bigint, verified_count bigint, rejected_count bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, public, pg_temp
AS $$
DECLARE v_uid uuid := auth.uid(); v_month date;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT (app.has_any_role('pengurus') OR app.has_any_role('yayasan')) THEN RAISE EXCEPTION 'FORBIDDEN: finance aggregate access required'; END IF;
  IF p_billing_month IS NULL THEN RAISE EXCEPTION 'INVALID_BILLING_MONTH'; END IF;
  v_month := date_trunc('month', p_billing_month)::date;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  SELECT 'finance.aggregate_viewed', v_uid, COALESCE(NULLIF(btrim(full_name), ''), 'Pengguna'), v_month::text,
    'tuition_payment_month', 'Ringkasan pembayaran syahriyah dibuka', jsonb_build_object('billing_month', v_month)
  FROM public.profiles WHERE id = v_uid;
  RETURN QUERY SELECT v_month, count(*), COALESCE(sum(tp.amount), 0),
    count(*) FILTER (WHERE tp.status = 'pending'), count(*) FILTER (WHERE tp.status = 'verified'),
    count(*) FILTER (WHERE tp.status = 'rejected')
  FROM public.tuition_payments tp WHERE tp.billing_month = v_month;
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
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT (
    app.has_any_role('pengurus')
    OR (app.has_any_role('santri') AND EXISTS (
      SELECT 1 FROM public.students s WHERE s.id = p_student_id AND s.profile_id = v_uid
    ))
    OR EXISTS (SELECT 1 FROM public.students s WHERE s.id = p_student_id AND s.guardian_profile_id = v_uid)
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
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO v_student FROM public.students
  WHERE id = p_student_id AND guardian_profile_id = v_uid AND is_active;
  IF v_student.id IS NULL THEN RAISE EXCEPTION 'FORBIDDEN: guardian relationship required'; END IF;

  SELECT jsonb_build_object(
    'mutabaah', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('log_date', x.log_date, 'checklist', x.checklist) ORDER BY x.log_date DESC)
      FROM (SELECT log_date, checklist FROM public.mutabaah_logs WHERE student_id = p_student_id ORDER BY log_date DESC LIMIT 7) x
    ), '[]'::jsonb),
    'halaqah', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('session_date', x.session_date, 'entry_type', x.entry_type,
        'surah_name', x.surah_name, 'ayah_from', x.ayah_from, 'ayah_to', x.ayah_to, 'quality_grade', x.quality_grade)
        ORDER BY x.session_date DESC, x.created_at DESC)
      FROM (SELECT session_date, entry_type, surah_name, ayah_from, ayah_to, quality_grade, created_at
        FROM public.halaqah_logs WHERE student_id = p_student_id ORDER BY session_date DESC, created_at DESC LIMIT 10) x
    ), '[]'::jsonb),
    'gate_passes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', x.id, 'reason', x.reason, 'destination', x.destination,
        'due_back_at', x.due_back_at, 'actual_back_at', x.actual_back_at, 'status', x.status,
        'created_at', x.created_at, 'out_at', x.out_at) ORDER BY x.created_at DESC)
      FROM (SELECT id, reason, destination, due_back_at, actual_back_at, status, created_at, out_at
        FROM public.gate_passes WHERE student_id = p_student_id ORDER BY created_at DESC LIMIT 10) x
    ), '[]'::jsonb),
    'health', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('care_status', x.care_status, 'created_at', x.created_at)
        ORDER BY x.created_at DESC)
      FROM (SELECT care_status, created_at FROM public.student_health_logs
        WHERE student_id = p_student_id ORDER BY created_at DESC LIMIT 5) x
    ), '[]'::jsonb),
    'report_cards', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', x.id, 'term_name', x.term_name, 'published_at', x.published_at,
        'pdf_file_id', x.pdf_file_id) ORDER BY x.published_at DESC NULLS LAST)
      FROM (
        SELECT rc.id, at.name AS term_name, rc.published_at,
          (SELECT sf.id FROM public.stored_files sf WHERE sf.related_report_card_id = rc.id
            AND sf.related_student_id = p_student_id AND sf.folder_category = 'rapor'
            AND sf.mime_type = 'application/pdf' ORDER BY sf.created_at DESC LIMIT 1) AS pdf_file_id
        FROM public.report_cards rc JOIN public.academic_terms at ON at.id = rc.term_id
        WHERE rc.student_id = p_student_id AND rc.status = 'published'
      ) x
    ), '[]'::jsonb)
  ) INTO v_result;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('guardian.portal_viewed', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Wali'), p_student_id::text,
    'student', 'Portal wali dibuka', jsonb_build_object('student_id', p_student_id));
  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.record_pocket_transaction(uuid, text, numeric, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_tuition_payment(uuid, date, numeric, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.verify_tuition_payment(uuid, text, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_finance_month_summary(date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_pocket_balance(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_guardian_portal_summary(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_pocket_transaction(uuid, text, numeric, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_tuition_payment(uuid, date, numeric, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_tuition_payment(uuid, text, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_finance_month_summary(date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_pocket_balance(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_guardian_portal_summary(uuid) TO authenticated;

COMMIT;
NOTIFY pgrst, 'reload schema';