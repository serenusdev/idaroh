BEGIN;

ALTER TABLE public.stored_files DROP CONSTRAINT IF EXISTS stored_files_folder_category_check;
ALTER TABLE public.stored_files
  ADD CONSTRAINT stored_files_folder_category_check
  CHECK (folder_category IN ('avatars', 'reports', 'resources', 'raw-imports', 'rapor', 'backups', 'violations', 'facilities', 'health'));

ALTER TABLE public.policy_settings
  ADD COLUMN IF NOT EXISTS gemini_health_daily_limit integer NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS gemini_feedback_daily_limit integer NOT NULL DEFAULT 20,
  ADD COLUMN IF NOT EXISTS anonymous_feedback_daily_limit integer NOT NULL DEFAULT 500;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'policy_settings_gemini_health_limit_chk' AND conrelid = 'public.policy_settings'::regclass) THEN
    ALTER TABLE public.policy_settings ADD CONSTRAINT policy_settings_gemini_health_limit_chk CHECK (gemini_health_daily_limit BETWEEN 0 AND 10000);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'policy_settings_gemini_feedback_limit_chk' AND conrelid = 'public.policy_settings'::regclass) THEN
    ALTER TABLE public.policy_settings ADD CONSTRAINT policy_settings_gemini_feedback_limit_chk CHECK (gemini_feedback_daily_limit BETWEEN 0 AND 10000);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'policy_settings_anonymous_feedback_limit_chk' AND conrelid = 'public.policy_settings'::regclass) THEN
    ALTER TABLE public.policy_settings ADD CONSTRAINT policy_settings_anonymous_feedback_limit_chk CHECK (anonymous_feedback_daily_limit BETWEEN 1 AND 100000);
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.student_health_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  symptoms text NOT NULL CHECK (char_length(btrim(symptoms)) BETWEEN 5 AND 3000),
  temperature_c numeric(4, 1) CHECK (temperature_c IS NULL OR temperature_c BETWEEN 30 AND 45),
  severity text NOT NULL DEFAULT 'routine' CHECK (severity IN ('routine', 'urgent', 'emergency')),
  care_status text NOT NULL DEFAULT 'recorded' CHECK (care_status IN ('recorded', 'under_treatment', 'referred', 'recovered')),
  ai_triage jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(ai_triage) = 'object'),
  evidence_file_id uuid REFERENCES public.stored_files(id) ON DELETE SET NULL,
  attendance_exception_id uuid REFERENCES public.attendance_exceptions(id) ON DELETE SET NULL,
  recorded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS student_health_logs_student_created_idx ON public.student_health_logs(student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS student_health_logs_status_created_idx ON public.student_health_logs(care_status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.anonymous_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tracking_code_hash text NOT NULL UNIQUE,
  category text NOT NULL CHECK (category IN ('akademik', 'kegiatan', 'fasilitas', 'kesehatan', 'lainnya')),
  target_team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 10 AND 5000),
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'under_review', 'responded', 'closed')),
  moderation_status text NOT NULL DEFAULT 'unreviewed' CHECK (moderation_status IN ('unreviewed', 'reviewed', 'redacted')),
  moderation_note text,
  response_text text,
  responded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS anonymous_feedback_team_status_created_idx ON public.anonymous_feedback(target_team_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS anonymous_feedback_status_created_idx ON public.anonymous_feedback(status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.anonymous_feedback_daily_limits (
  quota_date date PRIMARY KEY,
  submission_count integer NOT NULL DEFAULT 0 CHECK (submission_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.gemini_usage_daily (
  quota_date date NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('health', 'feedback')),
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (quota_date, purpose)
);

ALTER TABLE public.student_health_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anonymous_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anonymous_feedback_daily_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gemini_usage_daily ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_health_logs, public.anonymous_feedback, public.anonymous_feedback_daily_limits, public.gemini_usage_daily FROM PUBLIC, anon;
GRANT SELECT ON public.student_health_logs, public.anonymous_feedback TO authenticated;
GRANT ALL ON public.student_health_logs, public.anonymous_feedback, public.anonymous_feedback_daily_limits, public.gemini_usage_daily TO service_role;
REVOKE INSERT, UPDATE, DELETE ON public.student_health_logs, public.anonymous_feedback, public.anonymous_feedback_daily_limits, public.gemini_usage_daily FROM authenticated;

DROP POLICY IF EXISTS student_health_logs_read_scope ON public.student_health_logs;
CREATE POLICY student_health_logs_read_scope ON public.student_health_logs FOR SELECT TO authenticated
  USING (app.can_access_student_operational_data(student_id));
DROP POLICY IF EXISTS anonymous_feedback_read_scope ON public.anonymous_feedback;
CREATE POLICY anonymous_feedback_read_scope ON public.anonymous_feedback FOR SELECT TO authenticated
  USING (app.is_active_member() AND (app.has_any_role('pengurus') OR app.is_active_team_coordinator(target_team_id)));

CREATE OR REPLACE FUNCTION public.consume_gemini_daily_quota(p_purpose text, p_student_id uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  v_limit integer;
  v_count integer;
  v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF p_purpose = 'health' THEN
    IF p_student_id IS NULL OR NOT app.can_access_student_operational_data(p_student_id) THEN RAISE EXCEPTION 'FORBIDDEN: student team scope required'; END IF;
    SELECT COALESCE((SELECT gemini_health_daily_limit FROM public.policy_settings WHERE status = 'active' AND effective_from <= v_today ORDER BY effective_from DESC, created_at DESC LIMIT 1), 100) INTO v_limit;
  ELSIF p_purpose = 'feedback' THEN
    IF NOT app.has_any_role('pengurus') THEN RAISE EXCEPTION 'FORBIDDEN: feedback moderation requires pengurus'; END IF;
    SELECT COALESCE((SELECT gemini_feedback_daily_limit FROM public.policy_settings WHERE status = 'active' AND effective_from <= v_today ORDER BY effective_from DESC, created_at DESC LIMIT 1), 20) INTO v_limit;
  ELSE
    RAISE EXCEPTION 'INVALID_GEMINI_PURPOSE';
  END IF;

  INSERT INTO public.gemini_usage_daily(quota_date, purpose, request_count) VALUES (v_today, p_purpose, 0) ON CONFLICT DO NOTHING;
  SELECT request_count INTO v_count FROM public.gemini_usage_daily WHERE quota_date = v_today AND purpose = p_purpose FOR UPDATE;
  IF v_count >= v_limit THEN RETURN false; END IF;
  UPDATE public.gemini_usage_daily SET request_count = request_count + 1, updated_at = now() WHERE quota_date = v_today AND purpose = p_purpose;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('ai.quota_consumed', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), p_purpose, 'gemini_quota', 'Kuota permintaan AI dikonsumsi', jsonb_build_object('purpose', p_purpose, 'quota_date_wib', v_today));
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_student_health_log(
  p_student_id uuid, p_symptoms text, p_temperature_c numeric DEFAULT NULL, p_absence_days integer DEFAULT 0,
  p_severity text DEFAULT 'routine', p_ai_triage jsonb DEFAULT '{}'::jsonb, p_evidence_file_id uuid DEFAULT NULL
) RETURNS public.student_health_logs
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_student public.students%ROWTYPE;
  v_row public.student_health_logs;
  v_exception_id uuid;
  v_today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  v_end date;
  v_effective_severity text;
  v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT app.can_access_student_operational_data(p_student_id) THEN RAISE EXCEPTION 'FORBIDDEN: student team scope required'; END IF;
  IF char_length(btrim(COALESCE(p_symptoms, ''))) < 5 OR char_length(p_symptoms) > 3000 THEN RAISE EXCEPTION 'INVALID_HEALTH_SYMPTOMS'; END IF;
  IF p_temperature_c IS NOT NULL AND p_temperature_c NOT BETWEEN 30 AND 45 THEN RAISE EXCEPTION 'INVALID_HEALTH_TEMPERATURE'; END IF;
  IF p_absence_days IS NULL OR p_absence_days NOT BETWEEN 0 AND 30 THEN RAISE EXCEPTION 'INVALID_HEALTH_ABSENCE_DAYS'; END IF;
  IF p_severity IS NULL OR p_severity NOT IN ('routine', 'urgent', 'emergency') THEN RAISE EXCEPTION 'INVALID_HEALTH_SEVERITY'; END IF;
  IF jsonb_typeof(COALESCE(p_ai_triage, '{}'::jsonb)) <> 'object' OR octet_length(COALESCE(p_ai_triage, '{}'::jsonb)::text) > 12000
     OR (COALESCE(p_ai_triage, '{}'::jsonb) ?| ARRAY['diagnosis', 'prescription', 'medication_dose']) THEN RAISE EXCEPTION 'INVALID_HEALTH_TRIAGE'; END IF;
  SELECT * INTO v_student FROM public.students WHERE id = p_student_id AND is_active;
  IF v_student.id IS NULL THEN RAISE EXCEPTION 'STUDENT_NOT_FOUND'; END IF;
  v_effective_severity := p_severity;
  IF p_temperature_c >= 39.5 OR p_symptoms ~* '(sesak|sulit bernapas|tidak sadar|kejang|nyeri dada|pingsan|perdarahan berat|pendarahan berat)' THEN
    v_effective_severity := 'emergency';
  END IF;
  IF p_evidence_file_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.stored_files sf WHERE sf.id = p_evidence_file_id AND sf.folder_category = 'health'
      AND sf.visibility = 'private_sensitive' AND sf.owner_profile_id = v_uid AND sf.related_student_id = p_student_id
  ) THEN RAISE EXCEPTION 'HEALTH_EVIDENCE_NOT_ALLOWED'; END IF;

  INSERT INTO public.student_health_logs(student_id, symptoms, temperature_c, severity, ai_triage, evidence_file_id, recorded_by)
  VALUES (p_student_id, btrim(p_symptoms), p_temperature_c, v_effective_severity, COALESCE(p_ai_triage, '{}'::jsonb), p_evidence_file_id, v_uid)
  RETURNING * INTO v_row;

  IF v_student.profile_id IS NOT NULL AND p_absence_days > 0 THEN
    v_end := v_today + p_absence_days - 1;
    SELECT id INTO v_exception_id FROM public.attendance_exceptions
    WHERE user_id = v_student.profile_id AND type = 'sick' AND status = 'approved'
      AND date_from <= v_end AND date_to >= v_today ORDER BY date_from DESC LIMIT 1 FOR UPDATE;
    IF v_exception_id IS NULL THEN
      INSERT INTO public.attendance_exceptions(user_id, date_from, date_to, type, reason, status, decided_by, decided_at)
      VALUES (v_student.profile_id, v_today, v_end, 'sick', 'Sakit; lihat catatan kesehatan ber-scope.', 'approved', v_uid, now())
      RETURNING id INTO v_exception_id;
    ELSE
      UPDATE public.attendance_exceptions SET date_from = LEAST(date_from, v_today), date_to = GREATEST(date_to, v_end), decided_by = v_uid, decided_at = now()
      WHERE id = v_exception_id;
    END IF;
    UPDATE public.student_health_logs SET attendance_exception_id = v_exception_id WHERE id = v_row.id RETURNING * INTO v_row;
  END IF;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('student.health_log_created', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'student_health_log', 'Catatan kesehatan dibuat', jsonb_build_object('student_id', p_student_id, 'absence_exception_created', v_exception_id IS NOT NULL, 'triage_present', p_ai_triage IS NOT NULL AND p_ai_triage <> '{}'::jsonb));
  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_student_health_log_status(p_log_id uuid, p_care_status text)
RETURNS public.student_health_logs
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_row public.student_health_logs; v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO v_row FROM public.student_health_logs WHERE id = p_log_id FOR UPDATE;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'HEALTH_LOG_NOT_FOUND'; END IF;
  IF NOT app.can_access_student_operational_data(v_row.student_id) THEN RAISE EXCEPTION 'FORBIDDEN: student team scope required'; END IF;
  IF p_care_status IS NULL OR p_care_status NOT IN ('recorded', 'under_treatment', 'referred', 'recovered') THEN RAISE EXCEPTION 'INVALID_HEALTH_STATUS'; END IF;
  UPDATE public.student_health_logs SET care_status = p_care_status, updated_at = now() WHERE id = p_log_id RETURNING * INTO v_row;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('student.health_status_updated', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'student_health_log', 'Status perawatan diperbarui', jsonb_build_object('student_id', v_row.student_id, 'care_status', p_care_status));
  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_anonymous_feedback(p_category text, p_target_team_id uuid, p_message text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, extensions, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  v_limit integer;
  v_count integer;
  v_code text := encode(gen_random_bytes(16), 'hex');
  v_row public.anonymous_feedback;
BEGIN
  IF v_uid IS NOT NULL AND NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF p_category IS NULL OR p_category NOT IN ('akademik', 'kegiatan', 'fasilitas', 'kesehatan', 'lainnya') THEN RAISE EXCEPTION 'INVALID_FEEDBACK_CATEGORY'; END IF;
  IF char_length(btrim(COALESCE(p_message, ''))) < 10 OR char_length(p_message) > 5000 THEN RAISE EXCEPTION 'INVALID_FEEDBACK_MESSAGE'; END IF;
  IF p_target_team_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.teams WHERE id = p_target_team_id AND status = 'active') THEN RAISE EXCEPTION 'FEEDBACK_TEAM_NOT_FOUND'; END IF;
  SELECT COALESCE((SELECT anonymous_feedback_daily_limit FROM public.policy_settings WHERE status = 'active' AND effective_from <= v_today ORDER BY effective_from DESC, created_at DESC LIMIT 1), 500) INTO v_limit;
  INSERT INTO public.anonymous_feedback_daily_limits(quota_date, submission_count) VALUES (v_today, 0) ON CONFLICT DO NOTHING;
  SELECT submission_count INTO v_count FROM public.anonymous_feedback_daily_limits WHERE quota_date = v_today FOR UPDATE;
  IF v_count >= v_limit THEN RAISE EXCEPTION 'FEEDBACK_RATE_LIMITED'; END IF;
  UPDATE public.anonymous_feedback_daily_limits SET submission_count = submission_count + 1, updated_at = now() WHERE quota_date = v_today;

  INSERT INTO public.anonymous_feedback(tracking_code_hash, category, target_team_id, message)
  VALUES (encode(extensions.digest(v_code, 'sha256'), 'hex'), p_category, p_target_team_id, btrim(p_message))
  RETURNING * INTO v_row;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('feedback.anonymous_submitted', NULL, 'Anonim', v_row.id::text, 'anonymous_feedback', 'Aspirasi anonim diterima', jsonb_build_object('feedback_id', v_row.id, 'category', v_row.category));
  RETURN v_code;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_anonymous_feedback_status(p_tracking_code text)
RETURNS TABLE(is_found boolean, status text, response_text text, responded_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
  SELECT true, af.status, af.response_text, af.responded_at
  FROM public.anonymous_feedback af
  WHERE p_tracking_code ~ '^[a-f0-9]{32}$'
    AND af.tracking_code_hash = encode(extensions.digest(p_tracking_code, 'sha256'), 'hex')
  UNION ALL
  SELECT false, NULL::text, NULL::text, NULL::timestamptz
  WHERE NOT EXISTS (
    SELECT 1 FROM public.anonymous_feedback af
    WHERE p_tracking_code ~ '^[a-f0-9]{32}$'
      AND af.tracking_code_hash = encode(extensions.digest(p_tracking_code, 'sha256'), 'hex')
  )
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.update_anonymous_feedback(
  p_feedback_id uuid, p_status text, p_moderation_status text, p_moderation_note text, p_response_text text
) RETURNS public.anonymous_feedback
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_row public.anonymous_feedback; v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT (app.has_any_role('pengurus') OR app.has_any_role('koordinator')) THEN RAISE EXCEPTION 'FORBIDDEN: feedback management permission required'; END IF;
  SELECT * INTO v_row FROM public.anonymous_feedback WHERE id = p_feedback_id FOR UPDATE;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'FEEDBACK_NOT_FOUND'; END IF;
  IF NOT app.has_any_role('pengurus') AND NOT app.is_active_team_coordinator(v_row.target_team_id) THEN RAISE EXCEPTION 'FORBIDDEN: feedback team scope required'; END IF;
  IF p_status IS NULL OR p_status NOT IN ('under_review', 'responded', 'closed') OR p_moderation_status IS NULL OR p_moderation_status NOT IN ('unreviewed', 'reviewed', 'redacted') THEN RAISE EXCEPTION 'INVALID_FEEDBACK_STATUS'; END IF;
  IF p_status = 'responded' AND char_length(btrim(COALESCE(p_response_text, ''))) < 3 THEN RAISE EXCEPTION 'FEEDBACK_RESPONSE_REQUIRED'; END IF;
  IF char_length(COALESCE(p_moderation_note, '')) > 1000 OR char_length(COALESCE(p_response_text, '')) > 3000 THEN RAISE EXCEPTION 'FEEDBACK_RESPONSE_TOO_LONG'; END IF;
  UPDATE public.anonymous_feedback SET status = p_status, moderation_status = p_moderation_status,
    moderation_note = NULLIF(btrim(p_moderation_note), ''), response_text = NULLIF(btrim(p_response_text), ''),
    responded_by = CASE WHEN p_status = 'responded' THEN v_uid ELSE responded_by END,
    responded_at = CASE WHEN p_status = 'responded' THEN now() ELSE responded_at END,
    updated_at = now()
  WHERE id = p_feedback_id RETURNING * INTO v_row;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('feedback.anonymous_updated', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'anonymous_feedback', 'Moderasi aspirasi diperbarui', jsonb_build_object('status', p_status, 'moderation_status', p_moderation_status, 'response_present', p_response_text IS NOT NULL));
  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.consume_gemini_daily_quota(p_purpose text, p_student_id uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_today date := (now() AT TIME ZONE 'Asia/Jakarta')::date; v_limit integer; v_count integer; v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF p_purpose = 'health' THEN
    IF p_student_id IS NULL OR NOT app.can_access_student_operational_data(p_student_id) THEN RAISE EXCEPTION 'FORBIDDEN: student team scope required'; END IF;
    SELECT COALESCE((SELECT gemini_health_daily_limit FROM public.policy_settings WHERE status = 'active' AND effective_from <= v_today ORDER BY effective_from DESC, created_at DESC LIMIT 1), 100) INTO v_limit;
  ELSIF p_purpose = 'feedback' THEN
    IF NOT app.has_any_role('pengurus') THEN RAISE EXCEPTION 'FORBIDDEN: feedback moderation requires pengurus'; END IF;
    SELECT COALESCE((SELECT gemini_feedback_daily_limit FROM public.policy_settings WHERE status = 'active' AND effective_from <= v_today ORDER BY effective_from DESC, created_at DESC LIMIT 1), 20) INTO v_limit;
  ELSE
    RAISE EXCEPTION 'INVALID_GEMINI_PURPOSE';
  END IF;
  INSERT INTO public.gemini_usage_daily(quota_date, purpose, request_count) VALUES (v_today, p_purpose, 0) ON CONFLICT DO NOTHING;
  SELECT request_count INTO v_count FROM public.gemini_usage_daily WHERE quota_date = v_today AND purpose = p_purpose FOR UPDATE;
  IF v_count >= v_limit THEN RETURN false; END IF;
  UPDATE public.gemini_usage_daily SET request_count = request_count + 1, updated_at = now() WHERE quota_date = v_today AND purpose = p_purpose;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('ai.quota_consumed', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), p_purpose, 'gemini_quota', 'Kuota permintaan AI dikonsumsi', jsonb_build_object('purpose', p_purpose, 'quota_date_wib', v_today));
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_gemini_daily_quota(text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_student_health_log(uuid,text,numeric,integer,text,jsonb,uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_student_health_log_status(uuid,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_anonymous_feedback(text,uuid,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_anonymous_feedback_status(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_anonymous_feedback(uuid,text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_gemini_daily_quota(text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_student_health_log(uuid,text,numeric,integer,text,jsonb,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_student_health_log_status(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_anonymous_feedback(text,uuid,text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_anonymous_feedback_status(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_anonymous_feedback(uuid,text,text,text,text) TO authenticated;

COMMIT;
NOTIFY pgrst, 'reload schema';