BEGIN;

ALTER TABLE public.stored_files
  ADD COLUMN IF NOT EXISTS related_team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL;
ALTER TABLE public.stored_files DROP CONSTRAINT IF EXISTS stored_files_folder_category_check;
ALTER TABLE public.stored_files
  ADD CONSTRAINT stored_files_folder_category_check
  CHECK (folder_category IN ('avatars', 'reports', 'resources', 'raw-imports', 'rapor', 'backups', 'violations', 'facilities'));
CREATE INDEX IF NOT EXISTS stored_files_related_team_idx
  ON public.stored_files(related_team_id) WHERE related_team_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.student_violations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  violation_type text NOT NULL CHECK (char_length(btrim(violation_type)) BETWEEN 2 AND 80),
  severity text NOT NULL CHECK (severity IN ('ringan', 'sedang', 'berat')),
  severity_points integer GENERATED ALWAYS AS (CASE severity WHEN 'ringan' THEN 1 WHEN 'sedang' THEN 3 WHEN 'berat' THEN 5 END) STORED,
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 5 AND 4000),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  evidence_file_id uuid REFERENCES public.stored_files(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'reported' CHECK (status IN ('reported', 'under_review', 'resolved', 'dismissed')),
  follow_up text,
  reported_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status IN ('resolved', 'dismissed')) = (resolved_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS student_violations_student_created_idx ON public.student_violations(student_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS student_violations_status_severity_idx ON public.student_violations(status, severity, occurred_at DESC);

CREATE TABLE IF NOT EXISTS public.facility_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_name text NOT NULL CHECK (char_length(btrim(asset_name)) BETWEEN 2 AND 120),
  asset_category text NOT NULL CHECK (char_length(btrim(asset_category)) BETWEEN 2 AND 80),
  location text NOT NULL CHECK (char_length(btrim(location)) BETWEEN 2 AND 160),
  team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  condition text NOT NULL DEFAULT 'baik' CHECK (condition IN ('baik', 'perlu_perbaikan', 'rusak')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'maintenance', 'retired')),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS facility_assets_team_status_idx ON public.facility_assets(team_id, status);

CREATE TABLE IF NOT EXISTS public.facility_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid REFERENCES public.facility_assets(id) ON DELETE SET NULL,
  team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 5 AND 4000),
  location text NOT NULL CHECK (char_length(btrim(location)) BETWEEN 2 AND 160),
  classification text NOT NULL CHECK (classification IN ('repair', 'procurement')),
  urgency text NOT NULL CHECK (urgency IN ('low', 'normal', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed', 'rejected')),
  evidence_file_id uuid REFERENCES public.stored_files(id) ON DELETE SET NULL,
  resolution text,
  reported_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status IN ('resolved', 'closed')) = (resolved_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS facility_tickets_team_status_created_idx ON public.facility_tickets(team_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS facility_tickets_classification_status_idx ON public.facility_tickets(classification, status, created_at DESC);

ALTER TABLE public.student_violations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_tickets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_violations, public.facility_assets, public.facility_tickets FROM PUBLIC, anon;
GRANT SELECT ON public.student_violations, public.facility_assets, public.facility_tickets TO authenticated;
GRANT ALL ON public.student_violations, public.facility_assets, public.facility_tickets TO service_role;
REVOKE INSERT, UPDATE, DELETE ON public.student_violations, public.facility_assets, public.facility_tickets FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.gate_passes FROM authenticated;
GRANT SELECT ON public.gate_passes TO authenticated;

DROP POLICY IF EXISTS stored_files_select ON public.stored_files;
DROP POLICY IF EXISTS stored_files_insert ON public.stored_files;
DROP POLICY IF EXISTS stored_files_update ON public.stored_files;
DROP POLICY IF EXISTS stored_files_delete ON public.stored_files;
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
    )
  );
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
CREATE POLICY stored_files_update ON public.stored_files FOR UPDATE TO authenticated
  USING (app.is_active_member() AND (app.has_any_role('pengurus') OR (folder_category = 'avatars' AND owner_profile_id = auth.uid() AND visibility = 'public_cached')))
  WITH CHECK (app.is_active_member() AND (app.has_any_role('pengurus') OR (folder_category = 'avatars' AND owner_profile_id = auth.uid() AND visibility = 'public_cached')));
CREATE POLICY stored_files_delete ON public.stored_files FOR DELETE TO authenticated
  USING (app.is_active_member() AND (app.has_any_role('pengurus') OR (folder_category = 'avatars' AND owner_profile_id = auth.uid() AND visibility = 'public_cached')));

DROP POLICY IF EXISTS student_violations_read_scope ON public.student_violations;
CREATE POLICY student_violations_read_scope ON public.student_violations FOR SELECT TO authenticated USING (app.can_access_student_operational_data(student_id));
DROP POLICY IF EXISTS facility_assets_read_scope ON public.facility_assets;
CREATE POLICY facility_assets_read_scope ON public.facility_assets FOR SELECT TO authenticated
  USING (app.is_active_member() AND (app.has_any_role('pengurus') OR app.is_active_team_coordinator(team_id)));
DROP POLICY IF EXISTS facility_tickets_read_scope ON public.facility_tickets;
CREATE POLICY facility_tickets_read_scope ON public.facility_tickets FOR SELECT TO authenticated
  USING (app.is_active_member() AND (app.has_any_role('pengurus') OR app.is_active_team_coordinator(team_id)));

DROP POLICY IF EXISTS gate_passes_read_scoped ON public.gate_passes;
DROP POLICY IF EXISTS gate_passes_request_scoped ON public.gate_passes;
CREATE POLICY gate_passes_read_scoped ON public.gate_passes FOR SELECT TO authenticated
  USING (
    app.is_active_member() AND (
      app.has_any_role('pengurus')
      OR app.can_access_student_operational_data(student_id)
      OR (app.has_any_role('santri') AND EXISTS (SELECT 1 FROM public.students s WHERE s.id = gate_passes.student_id AND s.profile_id = auth.uid()))
    )
  );

CREATE OR REPLACE FUNCTION public.create_student_violation(
  p_student_id uuid, p_violation_type text, p_severity text, p_description text, p_evidence_file_id uuid DEFAULT NULL
) RETURNS public.student_violations
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_row public.student_violations; v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT app.can_access_student_operational_data(p_student_id) THEN RAISE EXCEPTION 'FORBIDDEN: student team scope required'; END IF;
  IF NULLIF(btrim(p_violation_type), '') IS NULL OR char_length(btrim(p_violation_type)) > 80 OR char_length(btrim(COALESCE(p_description, ''))) < 5 OR char_length(p_description) > 4000 THEN RAISE EXCEPTION 'INVALID_VIOLATION_INPUT'; END IF;
  IF p_severity IS NULL OR p_severity NOT IN ('ringan', 'sedang', 'berat') THEN RAISE EXCEPTION 'INVALID_VIOLATION_SEVERITY'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = p_student_id AND is_active) THEN RAISE EXCEPTION 'STUDENT_NOT_FOUND'; END IF;
  IF p_evidence_file_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.stored_files sf WHERE sf.id = p_evidence_file_id AND sf.folder_category = 'violations'
      AND sf.visibility = 'private_sensitive' AND sf.owner_profile_id = v_uid AND sf.related_student_id = p_student_id
  ) THEN RAISE EXCEPTION 'VIOLATION_EVIDENCE_NOT_ALLOWED'; END IF;
  INSERT INTO public.student_violations(student_id, violation_type, severity, description, evidence_file_id, reported_by, updated_by)
  VALUES (p_student_id, btrim(p_violation_type), p_severity, btrim(p_description), p_evidence_file_id, v_uid, v_uid)
  RETURNING * INTO v_row;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('student.violation_reported', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'student_violation', 'Pelanggaran santri dicatat', jsonb_build_object('student_id', p_student_id, 'severity', p_severity, 'evidence_attached', p_evidence_file_id IS NOT NULL));
  RETURN v_row;
END; $$;

CREATE OR REPLACE FUNCTION public.update_student_violation(p_violation_id uuid, p_status text, p_follow_up text)
RETURNS public.student_violations
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_row public.student_violations; v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO v_row FROM public.student_violations WHERE id = p_violation_id FOR UPDATE;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'VIOLATION_NOT_FOUND'; END IF;
  IF NOT app.can_access_student_operational_data(v_row.student_id) THEN RAISE EXCEPTION 'FORBIDDEN: student team scope required'; END IF;
  IF p_status IS NULL OR p_status NOT IN ('under_review', 'resolved', 'dismissed') OR char_length(btrim(COALESCE(p_follow_up, ''))) < 3 OR char_length(p_follow_up) > 2000 THEN RAISE EXCEPTION 'INVALID_VIOLATION_FOLLOW_UP'; END IF;
  IF v_row.status IN ('resolved', 'dismissed') THEN RAISE EXCEPTION 'VIOLATION_ALREADY_CLOSED'; END IF;
  IF p_status IN ('resolved', 'dismissed') AND v_row.reported_by = v_uid THEN RAISE EXCEPTION 'SELF_REVIEW_FORBIDDEN'; END IF;
  UPDATE public.student_violations SET status = p_status, follow_up = btrim(p_follow_up), updated_by = v_uid,
    resolved_by = CASE WHEN p_status IN ('resolved', 'dismissed') THEN v_uid ELSE NULL END,
    resolved_at = CASE WHEN p_status IN ('resolved', 'dismissed') THEN now() ELSE NULL END, updated_at = now()
  WHERE id = p_violation_id RETURNING * INTO v_row;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('student.violation_follow_up', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'student_violation', 'Tindak lanjut pelanggaran diperbarui', jsonb_build_object('student_id', v_row.student_id, 'status', p_status));
  RETURN v_row;
END; $$;

CREATE OR REPLACE FUNCTION public.create_facility_asset(p_asset_name text, p_asset_category text, p_location text, p_team_id uuid, p_quantity integer DEFAULT 1)
RETURNS public.facility_assets
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_row public.facility_assets; v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT app.has_any_role('pengurus') THEN RAISE EXCEPTION 'FORBIDDEN: inventory write requires pengurus'; END IF;
  IF p_quantity IS NULL OR p_quantity < 0 OR NULLIF(btrim(p_asset_name), '') IS NULL OR NULLIF(btrim(p_asset_category), '') IS NULL OR NULLIF(btrim(p_location), '') IS NULL THEN RAISE EXCEPTION 'INVALID_FACILITY_ASSET'; END IF;
  IF p_team_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.teams WHERE id = p_team_id AND status = 'active') THEN RAISE EXCEPTION 'TEAM_NOT_FOUND'; END IF;
  INSERT INTO public.facility_assets(asset_name, asset_category, location, team_id, quantity, created_by, updated_by)
  VALUES (btrim(p_asset_name), btrim(p_asset_category), btrim(p_location), p_team_id, p_quantity, v_uid, v_uid) RETURNING * INTO v_row;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('facility.asset_created', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'facility_asset', 'Aset sarpras dicatat', jsonb_build_object('team_id', p_team_id, 'quantity', p_quantity));
  RETURN v_row;
END; $$;

CREATE OR REPLACE FUNCTION public.update_facility_asset(p_asset_id uuid, p_condition text, p_status text, p_quantity integer)
RETURNS public.facility_assets
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_row public.facility_assets; v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT app.has_any_role('pengurus') THEN RAISE EXCEPTION 'FORBIDDEN: inventory write requires pengurus'; END IF;
  IF p_condition IS NULL OR p_condition NOT IN ('baik', 'perlu_perbaikan', 'rusak') OR p_status IS NULL OR p_status NOT IN ('active', 'maintenance', 'retired') OR p_quantity IS NULL OR p_quantity < 0 THEN RAISE EXCEPTION 'INVALID_FACILITY_ASSET'; END IF;
  UPDATE public.facility_assets SET condition = p_condition, status = p_status, quantity = p_quantity, updated_by = v_uid, updated_at = now()
  WHERE id = p_asset_id RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'FACILITY_ASSET_NOT_FOUND'; END IF;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('facility.asset_updated', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'facility_asset', 'Kondisi inventaris diperbarui', jsonb_build_object('status', p_status, 'condition', p_condition, 'quantity', p_quantity));
  RETURN v_row;
END; $$;

CREATE OR REPLACE FUNCTION public.create_facility_ticket(p_title text, p_description text, p_location text, p_classification text, p_urgency text, p_team_id uuid, p_asset_id uuid DEFAULT NULL, p_evidence_file_id uuid DEFAULT NULL)
RETURNS public.facility_tickets
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_row public.facility_tickets; v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT (app.has_any_role('pengurus') OR app.has_any_role('koordinator')) THEN RAISE EXCEPTION 'FORBIDDEN: facility ticket permission required'; END IF;
  IF NULLIF(btrim(p_title), '') IS NULL OR char_length(p_title) > 160 OR char_length(btrim(COALESCE(p_description, ''))) < 5 OR char_length(p_description) > 4000 OR NULLIF(btrim(p_location), '') IS NULL THEN RAISE EXCEPTION 'INVALID_FACILITY_TICKET'; END IF;
  IF p_classification IS NULL OR p_classification NOT IN ('repair', 'procurement') OR p_urgency IS NULL OR p_urgency NOT IN ('low', 'normal', 'high', 'urgent') THEN RAISE EXCEPTION 'INVALID_FACILITY_TICKET'; END IF;
  IF app.has_any_role('koordinator') AND NOT app.has_any_role('pengurus') AND NOT app.is_active_team_coordinator(p_team_id) THEN RAISE EXCEPTION 'FORBIDDEN: facility team scope required'; END IF;
  IF p_team_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.teams WHERE id = p_team_id AND status = 'active') THEN RAISE EXCEPTION 'TEAM_NOT_FOUND'; END IF;
  IF p_asset_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.facility_assets WHERE id = p_asset_id AND (team_id IS NULL OR team_id = p_team_id)) THEN RAISE EXCEPTION 'FACILITY_ASSET_NOT_FOUND'; END IF;
  IF p_evidence_file_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.stored_files sf WHERE sf.id = p_evidence_file_id AND sf.folder_category = 'facilities'
      AND sf.visibility = 'private_sensitive' AND sf.owner_profile_id = v_uid AND sf.related_team_id IS NOT DISTINCT FROM p_team_id
  ) THEN RAISE EXCEPTION 'FACILITY_EVIDENCE_NOT_ALLOWED'; END IF;
  INSERT INTO public.facility_tickets(asset_id, team_id, title, description, location, classification, urgency, evidence_file_id, reported_by, updated_by)
  VALUES (p_asset_id, p_team_id, btrim(p_title), btrim(p_description), btrim(p_location), p_classification, p_urgency, p_evidence_file_id, v_uid, v_uid) RETURNING * INTO v_row;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('facility.ticket_created', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'facility_ticket', 'Tiket sarpras dibuat', jsonb_build_object('classification', p_classification, 'urgency', p_urgency, 'team_id', p_team_id));
  RETURN v_row;
END; $$;

CREATE OR REPLACE FUNCTION public.update_facility_ticket(p_ticket_id uuid, p_status text, p_resolution text)
RETURNS public.facility_tickets
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_row public.facility_tickets; v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT (app.has_any_role('pengurus') OR app.has_any_role('koordinator')) THEN RAISE EXCEPTION 'FORBIDDEN: facility ticket permission required'; END IF;
  IF p_status IS NULL OR p_status NOT IN ('open', 'in_progress', 'resolved', 'closed', 'rejected') THEN RAISE EXCEPTION 'INVALID_FACILITY_STATUS'; END IF;
  SELECT * INTO v_row FROM public.facility_tickets WHERE id = p_ticket_id FOR UPDATE;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'FACILITY_TICKET_NOT_FOUND'; END IF;
  IF NOT app.has_any_role('pengurus') AND NOT app.is_active_team_coordinator(v_row.team_id) THEN RAISE EXCEPTION 'FORBIDDEN: facility team scope required'; END IF;
  IF v_row.status IN ('resolved', 'closed', 'rejected') THEN RAISE EXCEPTION 'FACILITY_TICKET_ALREADY_CLOSED'; END IF;
  IF p_status IN ('resolved', 'closed', 'rejected') AND v_row.reported_by = v_uid THEN RAISE EXCEPTION 'SELF_REVIEW_FORBIDDEN'; END IF;
  IF p_status IN ('resolved', 'closed', 'rejected') AND char_length(btrim(COALESCE(p_resolution, ''))) < 3 THEN RAISE EXCEPTION 'FACILITY_RESOLUTION_REQUIRED'; END IF;
  UPDATE public.facility_tickets SET status = p_status, resolution = NULLIF(btrim(p_resolution), ''), updated_by = v_uid,
    resolved_by = CASE WHEN p_status IN ('resolved', 'closed', 'rejected') THEN v_uid ELSE NULL END,
    resolved_at = CASE WHEN p_status IN ('resolved', 'closed') THEN now() ELSE NULL END, updated_at = now()
  WHERE id = p_ticket_id RETURNING * INTO v_row;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('facility.ticket_updated', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'facility_ticket', 'Status tiket sarpras diperbarui', jsonb_build_object('status', p_status, 'team_id', v_row.team_id));
  RETURN v_row;
END; $$;

CREATE OR REPLACE FUNCTION public.request_gate_pass(p_student_id uuid, p_reason text, p_destination text, p_due_back_at timestamptz)
RETURNS public.gate_passes
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_row public.gate_passes; v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = p_student_id AND is_active) THEN RAISE EXCEPTION 'GATE_PASS_NOT_FOUND'; END IF;
  IF NOT (app.can_access_student_operational_data(p_student_id) OR (app.has_any_role('santri') AND EXISTS (SELECT 1 FROM public.students WHERE id = p_student_id AND profile_id = v_uid))) THEN RAISE EXCEPTION 'FORBIDDEN: student team scope required'; END IF;
  IF char_length(btrim(COALESCE(p_reason, ''))) < 3 OR char_length(p_reason) > 1000 OR char_length(btrim(COALESCE(p_destination, ''))) < 2 OR char_length(p_destination) > 200 THEN RAISE EXCEPTION 'INVALID_GATE_PASS_INPUT'; END IF;
  IF p_due_back_at IS NULL OR p_due_back_at <= now() OR p_due_back_at > now() + interval '30 days' THEN RAISE EXCEPTION 'DUE_BACK_MUST_BE_FUTURE'; END IF;
  INSERT INTO public.gate_passes(student_id, reason, destination, due_back_at, created_by)
  VALUES (p_student_id, btrim(p_reason), btrim(p_destination), p_due_back_at, v_uid) RETURNING * INTO v_row;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('gate_pass.requested', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Santri'), v_row.id::text, 'gate_pass', 'Pengajuan izin keluar dibuat', jsonb_build_object('student_id', p_student_id, 'due_back_at_wib', to_char(p_due_back_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI:SS')));
  RETURN v_row;
END; $$;

CREATE OR REPLACE FUNCTION public.approve_gate_pass_v2(p_gate_pass_id uuid, p_approved boolean, p_note text DEFAULT NULL)
RETURNS public.gate_passes
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_row public.gate_passes; v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO v_row FROM public.gate_passes WHERE id = p_gate_pass_id FOR UPDATE;
  IF v_row.id IS NULL OR v_row.status <> 'pending' THEN RAISE EXCEPTION 'GATE_PASS_NOT_PENDING'; END IF;
  IF NOT app.can_access_student_operational_data(v_row.student_id) THEN RAISE EXCEPTION 'FORBIDDEN: student team scope required'; END IF;
  IF v_row.created_by = v_uid THEN RAISE EXCEPTION 'SELF_REVIEW_FORBIDDEN'; END IF;
  IF p_approved IS NULL OR (NOT p_approved AND char_length(btrim(COALESCE(p_note, ''))) < 3) THEN RAISE EXCEPTION 'GATE_PASS_REVIEW_NOTE_REQUIRED'; END IF;
  UPDATE public.gate_passes SET status = CASE WHEN p_approved THEN 'approved' ELSE 'rejected' END,
    approved_by = v_uid, approved_at = now(), review_note = CASE WHEN p_approved THEN NULL ELSE btrim(p_note) END, updated_at = now()
  WHERE id = p_gate_pass_id RETURNING * INTO v_row;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('gate_pass.reviewed', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'gate_pass', 'Pengajuan izin ditinjau', jsonb_build_object('approved', p_approved, 'note_present', p_note IS NOT NULL));
  RETURN v_row;
END; $$;

CREATE OR REPLACE FUNCTION public.approve_gate_pass(p_gate_pass_id uuid, p_approved boolean)
RETURNS public.gate_passes LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF p_approved IS DISTINCT FROM true THEN RAISE EXCEPTION 'GATE_PASS_REVIEW_NOTE_REQUIRED'; END IF;
  RETURN public.approve_gate_pass_v2(p_gate_pass_id, true, NULL);
END; $$;

CREATE OR REPLACE FUNCTION public.scan_gate_pass(p_qr_token text, p_direction text)
RETURNS public.gate_passes
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_row public.gate_passes; v_now timestamptz := now(); v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF p_direction IS NULL OR p_direction NOT IN ('out', 'back') OR NULLIF(btrim(p_qr_token), '') IS NULL THEN RAISE EXCEPTION 'INVALID_GATE_DIRECTION'; END IF;
  SELECT * INTO v_row FROM public.gate_passes WHERE qr_token = btrim(p_qr_token) FOR UPDATE;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'GATE_PASS_SCAN_NOT_ALLOWED'; END IF;
  IF NOT app.can_access_student_operational_data(v_row.student_id) THEN RAISE EXCEPTION 'FORBIDDEN: student team scope required'; END IF;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;

  IF p_direction = 'out' THEN
    IF v_row.status <> 'approved' THEN RAISE EXCEPTION 'GATE_PASS_SCAN_NOT_ALLOWED'; END IF;
    IF v_now > v_row.due_back_at THEN
      UPDATE public.gate_passes SET status = 'cancelled', updated_at = v_now WHERE id = v_row.id RETURNING * INTO v_row;
      INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
      VALUES ('gate_pass.expired', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'gate_pass', 'Izin kedaluwarsa sebelum keluar', jsonb_build_object('due_back_at_wib', to_char(v_row.due_back_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI:SS')));
      RETURN v_row;
    END IF;
    UPDATE public.gate_passes SET out_at = v_now, out_recorded_by = v_uid, status = 'out', updated_at = v_now WHERE id = v_row.id RETURNING * INTO v_row;
  ELSE
    IF v_row.status NOT IN ('out', 'overdue') OR v_row.out_at IS NULL THEN RAISE EXCEPTION 'GATE_PASS_SCAN_NOT_ALLOWED'; END IF;
    UPDATE public.gate_passes SET actual_back_at = v_now, back_recorded_by = v_uid, status = 'returned',
      returned_late = v_now > due_back_at,
      late_minutes = GREATEST(0, CEIL(EXTRACT(EPOCH FROM (v_now - due_back_at)) / 60)::integer), updated_at = v_now
    WHERE id = v_row.id RETURNING * INTO v_row;
  END IF;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('gate_pass.scanned', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'gate_pass', 'QR izin dipindai', jsonb_build_object('direction', p_direction, 'scanned_at_wib', to_char(v_now AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI:SS'), 'returned_late', v_row.returned_late));
  RETURN v_row;
END; $$;

CREATE OR REPLACE FUNCTION public.refresh_gate_pass_overdue()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_row public.gate_passes; v_count integer := 0; v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() OR NOT (app.has_any_role('pengurus') OR app.has_any_role('koordinator')) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  FOR v_row IN SELECT * FROM public.gate_passes gp WHERE gp.status IN ('approved', 'out') AND gp.due_back_at < now()
    AND app.can_access_student_operational_data(gp.student_id) FOR UPDATE
  LOOP
    IF v_row.status = 'approved' THEN
      UPDATE public.gate_passes SET status = 'cancelled', updated_at = now() WHERE id = v_row.id;
      INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail)
      VALUES ('gate_pass.expired', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'gate_pass', 'Izin disetujui kedaluwarsa sebelum digunakan');
    ELSE
      UPDATE public.gate_passes SET status = 'overdue', updated_at = now() WHERE id = v_row.id;
      INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail)
      VALUES ('gate_pass.overdue', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'gate_pass', 'Izin melewati batas kembali');
    END IF;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END; $$;

CREATE OR REPLACE FUNCTION public.resolve_gate_pass_token(p_qr_token text)
RETURNS TABLE(id uuid, status text, student_full_name text, nis text, destination text, reason text, out_at timestamptz, due_back_at timestamptz, is_overdue_now boolean, allowed_action text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  RETURN QUERY
  SELECT gp.id, gp.status, s.full_name, s.nis, gp.destination, gp.reason, gp.out_at, gp.due_back_at,
    (gp.status IN ('out', 'overdue') AND gp.due_back_at < now()),
    CASE WHEN gp.status = 'approved' AND gp.due_back_at >= now() THEN 'out' WHEN gp.status IN ('out', 'overdue') AND gp.out_at IS NOT NULL THEN 'back' ELSE NULL END
  FROM public.gate_passes gp JOIN public.students s ON s.id = gp.student_id
  WHERE gp.qr_token = btrim(p_qr_token) AND app.can_access_student_operational_data(gp.student_id);
END; $$;

CREATE OR REPLACE FUNCTION public.cancel_gate_pass(p_id uuid)
RETURNS public.gate_passes
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_row public.gate_passes; v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  SELECT * INTO v_row FROM public.gate_passes WHERE id = p_id FOR UPDATE;
  IF v_row.id IS NULL OR v_row.status NOT IN ('pending', 'approved') THEN RAISE EXCEPTION 'GATE_PASS_NOT_PENDING'; END IF;
  IF NOT ((app.has_any_role('santri') AND v_row.created_by = v_uid AND EXISTS (SELECT 1 FROM public.students s WHERE s.id = v_row.student_id AND s.profile_id = v_uid)) OR app.can_access_student_operational_data(v_row.student_id)) THEN RAISE EXCEPTION 'FORBIDDEN: student team scope required'; END IF;
  UPDATE public.gate_passes SET status = 'cancelled', updated_at = now() WHERE id = p_id RETURNING * INTO v_row;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail)
  VALUES ('gate_pass.cancelled', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Santri'), v_row.id::text, 'gate_pass', 'Izin dibatalkan');
  RETURN v_row;
END; $$;

CREATE OR REPLACE FUNCTION public.sync_term_activity_to_report_cards(p_term_id uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_term public.academic_terms%ROWTYPE; v_summaries jsonb;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT (app.has_any_role('pengurus') OR app.has_any_role('koordinator')) THEN RAISE EXCEPTION 'FORBIDDEN: report-card sync permission required'; END IF;
  SELECT * INTO v_term FROM public.academic_terms WHERE id = p_term_id;
  IF v_term.id IS NULL THEN RAISE EXCEPTION 'TERM_NOT_FOUND'; END IF;
  IF v_term.is_locked THEN RAISE EXCEPTION 'TERM_LOCKED'; END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'student_id', s.id,
    'attendance_summary', jsonb_build_object(
      'source', 'auto_idaroh',
      'present', (SELECT COUNT(*) FROM public.attendance_records ar WHERE ar.user_id = s.profile_id AND ar.attendance_date BETWEEN v_term.start_date AND v_term.end_date AND ar.classification IN ('on_time', 'grace')),
      'late', (SELECT COUNT(*) FROM public.attendance_records ar WHERE ar.user_id = s.profile_id AND ar.attendance_date BETWEEN v_term.start_date AND v_term.end_date AND ar.classification = 'late'),
      'excused', (SELECT COUNT(*) FROM public.attendance_exceptions ae WHERE ae.user_id = s.profile_id AND ae.status = 'approved' AND ae.date_from <= v_term.end_date AND ae.date_to >= v_term.start_date),
      'tasks_completed', (SELECT COUNT(DISTINCT t.id) FROM public.task_assignees ta JOIN public.tasks t ON t.id = ta.task_id WHERE ta.user_id = s.profile_id AND ta.unassigned_at IS NULL AND t.status = 'done' AND t.deleted_at IS NULL AND t.completed_at IS NOT NULL AND (t.completed_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN v_term.start_date AND v_term.end_date),
      'reports_submitted', (SELECT COUNT(*) FROM public.daily_reports dr WHERE dr.user_id = s.profile_id AND dr.submission_status = 'submitted' AND dr.report_date BETWEEN v_term.start_date AND v_term.end_date),
      'violations_count', (SELECT COUNT(*) FROM public.student_violations sv WHERE sv.student_id = s.id AND sv.status <> 'dismissed' AND (sv.occurred_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN v_term.start_date AND v_term.end_date),
      'violations_points', (SELECT COALESCE(SUM(sv.severity_points), 0) FROM public.student_violations sv WHERE sv.student_id = s.id AND sv.status <> 'dismissed' AND (sv.occurred_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN v_term.start_date AND v_term.end_date),
      'synced_at_wib', to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI:SS') || ' WIB'
    )
  )), '[]'::jsonb) INTO v_summaries
  FROM public.students s
  WHERE s.is_active AND s.profile_id IS NOT NULL AND app.can_access_student_operational_data(s.id);
  RETURN public.save_report_card_activity_summaries(p_term_id, v_summaries);
END; $$;

REVOKE ALL ON FUNCTION public.create_student_violation(uuid,text,text,text,uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_student_violation(uuid,text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_facility_asset(text,text,text,uuid,integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_facility_asset(uuid,text,text,integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_facility_ticket(text,text,text,text,text,uuid,uuid,uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_facility_ticket(uuid,text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.request_gate_pass(uuid,text,text,timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.approve_gate_pass(uuid,boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.approve_gate_pass_v2(uuid,boolean,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.scan_gate_pass(text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.refresh_gate_pass_overdue() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.resolve_gate_pass_token(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_gate_pass(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_student_violation(uuid,text,text,text,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_student_violation(uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_facility_asset(text,text,text,uuid,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_facility_asset(uuid,text,text,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_facility_ticket(text,text,text,text,text,uuid,uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_facility_ticket(uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_gate_pass(uuid,text,text,timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_gate_pass(uuid,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_gate_pass_v2(uuid,boolean,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.scan_gate_pass(text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_gate_pass_overdue() TO authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_gate_pass_token(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_gate_pass(uuid) TO authenticated;

COMMIT;
NOTIFY pgrst, 'reload schema';