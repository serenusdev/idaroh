BEGIN;

CREATE OR REPLACE FUNCTION public.verify_wave5_report_card(p_report_card_id uuid)
RETURNS public.report_cards
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.report_cards;
  v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO v_row FROM public.report_cards WHERE id = p_report_card_id FOR UPDATE;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'REPORT_CARD_NOT_FOUND'; END IF;
  IF NOT app.can_access_student_operational_data(v_row.student_id) THEN RAISE EXCEPTION 'FORBIDDEN: report-card team scope required'; END IF;
  IF v_row.status = 'draft' THEN
    IF v_row.drafted_by = v_uid OR v_row.updated_by = v_uid OR (v_row.drafted_by IS NULL AND v_row.updated_by IS NULL)
    THEN RAISE EXCEPTION 'SELF_REVIEW_FORBIDDEN'; END IF;
  ELSIF v_row.status = 'verified' AND v_row.verified_by IS NULL THEN
    IF v_row.drafted_by = v_uid OR v_row.updated_by = v_uid THEN RAISE EXCEPTION 'SELF_REVIEW_FORBIDDEN'; END IF;
  ELSE
    RAISE EXCEPTION 'INVALID_REPORT_CARD_TRANSITION';
  END IF;

  UPDATE public.report_cards
  SET status = 'verified', verified_by = v_uid, verified_at = now(), updated_at = now()
  WHERE id = v_row.id
  RETURNING * INTO v_row;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('academic.report_card_verified', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'report_card', 'Rapor diverifikasi', jsonb_build_object('student_id', v_row.student_id, 'term_id', v_row.term_id));
  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.verify_wave5_report_card(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_wave5_report_card(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_report_batch_job(
  p_term_id uuid,
  p_scope_team_id uuid,
  p_idempotency_key text
) RETURNS public.batch_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_job public.batch_jobs;
  v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT (app.has_any_role('pengurus') OR app.has_any_role('koordinator')) THEN RAISE EXCEPTION 'FORBIDDEN: report batch permission required'; END IF;
  IF p_term_id IS NULL OR NULLIF(btrim(p_idempotency_key), '') IS NULL OR char_length(p_idempotency_key) > 160 THEN RAISE EXCEPTION 'INVALID_BATCH_REQUEST'; END IF;

  SELECT * INTO v_job
  FROM public.batch_jobs
  WHERE created_by = v_uid AND idempotency_key = btrim(p_idempotency_key)
  FOR UPDATE;
  IF v_job.id IS NOT NULL THEN
    IF v_job.term_id IS DISTINCT FROM p_term_id OR v_job.scope_team_id IS DISTINCT FROM p_scope_team_id THEN
      RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED';
    END IF;
    RETURN v_job;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.academic_terms WHERE id = p_term_id AND NOT is_locked) THEN RAISE EXCEPTION 'TERM_NOT_FOUND_OR_LOCKED'; END IF;
  IF p_scope_team_id IS NULL AND NOT app.has_any_role('pengurus') THEN RAISE EXCEPTION 'TEAM_SCOPE_REQUIRED'; END IF;
  IF p_scope_team_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.teams WHERE id = p_scope_team_id AND status = 'active') THEN RAISE EXCEPTION 'TEAM_NOT_FOUND'; END IF;
  IF p_scope_team_id IS NOT NULL AND NOT app.has_any_role('pengurus') AND NOT app.is_active_team_coordinator(p_scope_team_id) THEN RAISE EXCEPTION 'FORBIDDEN: batch team scope required'; END IF;

  INSERT INTO public.batch_jobs(job_type, term_id, status, created_by, scope_team_id, idempotency_key, updated_at)
  VALUES ('REPORT_CARD_BATCH_PDF', p_term_id, 'queued', v_uid, p_scope_team_id, btrim(p_idempotency_key), now())
  ON CONFLICT (created_by, idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
  RETURNING * INTO v_job;
  IF v_job.id IS NULL THEN
    SELECT * INTO v_job
    FROM public.batch_jobs
    WHERE created_by = v_uid AND idempotency_key = btrim(p_idempotency_key)
    FOR UPDATE;
    IF v_job.term_id IS DISTINCT FROM p_term_id OR v_job.scope_team_id IS DISTINCT FROM p_scope_team_id THEN
      RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED';
    END IF;
    RETURN v_job;
  END IF;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('academic.report_batch_queued', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_job.id::text, 'batch_job', 'Batch rapor dimasukkan ke antrean', jsonb_build_object('term_id', p_term_id, 'scope_team_id', p_scope_team_id));
  RETURN v_job;
END;
$$;

REVOKE ALL ON FUNCTION public.create_report_batch_job(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_report_batch_job(uuid, uuid, text) TO authenticated;

COMMIT;
NOTIFY pgrst, 'reload schema';
