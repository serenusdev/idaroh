BEGIN;

ALTER TABLE public.policy_settings
  ADD COLUMN IF NOT EXISTS mutabaah_backdate_days integer NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS halaqah_backdate_days integer NOT NULL DEFAULT 30;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'policy_settings_mutabaah_backdate_days_chk'
      AND conrelid = 'public.policy_settings'::regclass
  ) THEN
    ALTER TABLE public.policy_settings
      ADD CONSTRAINT policy_settings_mutabaah_backdate_days_chk CHECK (mutabaah_backdate_days BETWEEN 0 AND 90);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'policy_settings_halaqah_backdate_days_chk'
      AND conrelid = 'public.policy_settings'::regclass
  ) THEN
    ALTER TABLE public.policy_settings
      ADD CONSTRAINT policy_settings_halaqah_backdate_days_chk CHECK (halaqah_backdate_days BETWEEN 0 AND 90);
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.student_team_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE RESTRICT,
  assigned_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  unassigned_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  unassigned_at timestamptz,
  CHECK ((unassigned_by IS NULL) = (unassigned_at IS NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS student_team_assignments_active_uidx
  ON public.student_team_assignments(student_id, team_id) WHERE unassigned_at IS NULL;
CREATE INDEX IF NOT EXISTS student_team_assignments_team_active_idx
  ON public.student_team_assignments(team_id, student_id) WHERE unassigned_at IS NULL;
CREATE INDEX IF NOT EXISTS student_team_assignments_student_active_idx
  ON public.student_team_assignments(student_id, team_id) WHERE unassigned_at IS NULL;

ALTER TABLE public.student_team_assignments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_team_assignments FROM PUBLIC, anon;
GRANT SELECT ON public.student_team_assignments TO authenticated;
GRANT ALL ON public.student_team_assignments TO service_role;
REVOKE INSERT, UPDATE, DELETE ON public.students, public.academic_terms, public.report_cards, public.batch_jobs,
  public.student_team_assignments, public.mutabaah_logs, public.halaqah_logs FROM authenticated;

ALTER TABLE public.report_cards
  ADD COLUMN IF NOT EXISTS drafted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS published_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

UPDATE public.report_cards
SET drafted_by = updated_by
WHERE drafted_by IS NULL AND updated_by IS NOT NULL;

ALTER TABLE public.stored_files
  ADD COLUMN IF NOT EXISTS related_report_card_id uuid REFERENCES public.report_cards(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS stored_files_related_report_card_idx
  ON public.stored_files(related_report_card_id) WHERE related_report_card_id IS NOT NULL;

ALTER TABLE public.batch_jobs
  ADD COLUMN IF NOT EXISTS scope_team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS event_id text,
  ADD COLUMN IF NOT EXISTS attempt_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS archive_file_id uuid REFERENCES public.stored_files(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS batch_jobs_created_idempotency_uidx
  ON public.batch_jobs(created_by, idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE OR REPLACE FUNCTION app.is_active_team_coordinator(p_team_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL
    AND app.is_active_member()
    AND app.has_any_role('koordinator')
    AND p_team_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.team_members tm
      JOIN public.teams t ON t.id = tm.team_id
      WHERE tm.team_id = p_team_id
        AND tm.user_id = auth.uid()
        AND tm.team_role = 'coordinator'
        AND tm.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date
        AND tm.valid_to IS NULL
        AND t.status = 'active'
    );
$$;

CREATE OR REPLACE FUNCTION app.can_access_student_operational_data(p_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL
    AND app.is_active_member()
    AND (
      app.has_any_role('pengurus')
      OR (
        app.has_any_role('koordinator')
        AND EXISTS (
          SELECT 1
          FROM public.student_team_assignments sta
          WHERE sta.student_id = p_student_id
            AND sta.unassigned_at IS NULL
            AND app.is_active_team_coordinator(sta.team_id)
        )
      )
    );
$$;

REVOKE ALL ON FUNCTION app.is_active_team_coordinator(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION app.can_access_student_operational_data(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION app.is_active_team_coordinator(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION app.can_access_student_operational_data(uuid) TO authenticated;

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
      OR (
        app.has_any_role('yayasan') AND folder_category = 'rapor' AND (
          (mime_type = 'application/zip' AND EXISTS (
            SELECT 1 FROM public.batch_jobs bj
            WHERE bj.archive_file_id = stored_files.id
              AND bj.job_type = 'REPORT_CARD_BATCH_PDF'
              AND bj.status = 'completed'
          ))
          OR (mime_type = 'application/pdf' AND EXISTS (
            SELECT 1 FROM public.report_cards rc
            WHERE rc.id = stored_files.related_report_card_id
              AND rc.student_id = stored_files.related_student_id
              AND rc.status = 'published'
          ))
        )
      )
      OR (related_student_id IS NOT NULL AND app.can_access_student_operational_data(related_student_id))
      OR EXISTS (
        SELECT 1 FROM public.report_cards rc
        JOIN public.students s ON s.id = rc.student_id
        WHERE rc.id = stored_files.related_report_card_id
          AND rc.student_id = stored_files.related_student_id
          AND rc.status = 'published'
          AND s.guardian_profile_id = auth.uid()
      )
    )
  );
CREATE POLICY stored_files_insert ON public.stored_files FOR INSERT TO authenticated
  WITH CHECK (
    app.is_active_member() AND (
      app.has_any_role('pengurus')
      OR (
        app.has_any_role('koordinator')
        AND owner_profile_id = auth.uid()
        AND (related_student_id IS NULL OR app.can_access_student_operational_data(related_student_id))
        AND (related_report_card_id IS NULL OR EXISTS (
          SELECT 1 FROM public.report_cards rc
          WHERE rc.id = related_report_card_id
            AND rc.student_id = related_student_id
            AND rc.status = 'published'
            AND app.can_access_student_operational_data(rc.student_id)
        ))
      )
      OR (folder_category = 'avatars' AND owner_profile_id = auth.uid() AND visibility = 'public_cached')
    )
  );
CREATE POLICY stored_files_update ON public.stored_files FOR UPDATE TO authenticated
  USING (
    app.is_active_member() AND (
      app.has_any_role('pengurus')
      OR (folder_category = 'avatars' AND owner_profile_id = auth.uid() AND visibility = 'public_cached')
    )
  )
  WITH CHECK (
    app.is_active_member() AND (
      app.has_any_role('pengurus')
      OR (folder_category = 'avatars' AND owner_profile_id = auth.uid() AND visibility = 'public_cached')
    )
  );
CREATE POLICY stored_files_delete ON public.stored_files FOR DELETE TO authenticated
  USING (
    app.is_active_member() AND (
      app.has_any_role('pengurus')
      OR (folder_category = 'avatars' AND owner_profile_id = auth.uid() AND visibility = 'public_cached')
    )
  );

DROP POLICY IF EXISTS students_admin_select ON public.students;
DROP POLICY IF EXISTS students_admin_write ON public.students;
DROP POLICY IF EXISTS students_self_select ON public.students;
DROP POLICY IF EXISTS students_operational_select ON public.students;
CREATE POLICY students_operational_select ON public.students FOR SELECT TO authenticated
  USING (
    app.is_active_member() AND (
      app.can_access_student_operational_data(id)
      OR profile_id = auth.uid()
      OR guardian_profile_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS academic_terms_admin_select ON public.academic_terms;
DROP POLICY IF EXISTS academic_terms_admin_write ON public.academic_terms;
DROP POLICY IF EXISTS academic_terms_authenticated_read ON public.academic_terms;
DROP POLICY IF EXISTS academic_terms_guardian_published_read ON public.academic_terms;
CREATE POLICY academic_terms_authenticated_read ON public.academic_terms FOR SELECT TO authenticated
  USING (
    app.is_active_member() AND app.has_any_role('santri', 'koordinator', 'pengurus', 'yayasan')
  );
CREATE POLICY academic_terms_guardian_published_read ON public.academic_terms FOR SELECT TO authenticated
  USING (
    app.is_active_member() AND EXISTS (
      SELECT 1 FROM public.report_cards rc
      JOIN public.students s ON s.id = rc.student_id
      WHERE rc.term_id = academic_terms.id
        AND rc.status = 'published'
        AND s.guardian_profile_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS report_cards_admin_all ON public.report_cards;
DROP POLICY IF EXISTS report_cards_student_published ON public.report_cards;
DROP POLICY IF EXISTS report_cards_operational_read ON public.report_cards;
DROP POLICY IF EXISTS report_cards_guardian_published ON public.report_cards;
DROP POLICY IF EXISTS report_cards_yayasan_published ON public.report_cards;
CREATE POLICY report_cards_operational_read ON public.report_cards FOR SELECT TO authenticated
  USING (app.can_access_student_operational_data(student_id));
CREATE POLICY report_cards_student_published ON public.report_cards FOR SELECT TO authenticated
  USING (
    app.is_active_member() AND status = 'published' AND EXISTS (
      SELECT 1 FROM public.students s WHERE s.id = report_cards.student_id AND s.profile_id = auth.uid()
    )
  );
CREATE POLICY report_cards_guardian_published ON public.report_cards FOR SELECT TO authenticated
  USING (
    app.is_active_member() AND status = 'published' AND EXISTS (
      SELECT 1 FROM public.students s WHERE s.id = report_cards.student_id AND s.guardian_profile_id = auth.uid()
    )
  );
CREATE POLICY report_cards_yayasan_published ON public.report_cards FOR SELECT TO authenticated
  USING (app.is_active_member() AND app.has_any_role('yayasan') AND status = 'published');

DROP POLICY IF EXISTS batch_jobs_admin_all ON public.batch_jobs;
DROP POLICY IF EXISTS batch_jobs_scoped_read ON public.batch_jobs;
CREATE POLICY batch_jobs_scoped_read ON public.batch_jobs FOR SELECT TO authenticated
  USING (
    app.is_active_member() AND (
      app.has_any_role('pengurus')
      OR app.is_active_team_coordinator(scope_team_id)
      OR (app.has_any_role('yayasan') AND job_type = 'REPORT_CARD_BATCH_PDF' AND status = 'completed' AND archive_file_id IS NOT NULL)
    )
  );

DROP POLICY IF EXISTS student_team_assignments_visible ON public.student_team_assignments;
CREATE POLICY student_team_assignments_visible ON public.student_team_assignments FOR SELECT TO authenticated
  USING (
    app.is_active_member() AND (
      app.has_any_role('pengurus')
      OR app.is_active_team_coordinator(team_id)
    )
  );

DROP POLICY IF EXISTS mutabaah_read_scope ON public.mutabaah_logs;
DROP POLICY IF EXISTS mutabaah_write_scope ON public.mutabaah_logs;
CREATE POLICY mutabaah_read_scope ON public.mutabaah_logs FOR SELECT TO authenticated
  USING (
    app.is_active_member() AND (
      app.can_access_student_operational_data(student_id)
      OR (app.has_any_role('santri') AND EXISTS (
        SELECT 1 FROM public.students s WHERE s.id = mutabaah_logs.student_id AND s.profile_id = auth.uid()
      ))
    )
  );

DROP POLICY IF EXISTS halaqah_read_scope ON public.halaqah_logs;
DROP POLICY IF EXISTS halaqah_write_scope ON public.halaqah_logs;
CREATE POLICY halaqah_read_scope ON public.halaqah_logs FOR SELECT TO authenticated
  USING (
    app.is_active_member() AND (
      app.can_access_student_operational_data(student_id)
      OR (app.has_any_role('santri') AND EXISTS (
        SELECT 1 FROM public.students s WHERE s.id = halaqah_logs.student_id AND s.profile_id = auth.uid()
      ))
    )
  );

CREATE OR REPLACE FUNCTION public.assign_student_to_team(
  p_student_id uuid,
  p_team_id uuid,
  p_is_assigned boolean DEFAULT true
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_assignment_id uuid;
  v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT app.has_any_role('pengurus') THEN RAISE EXCEPTION 'FORBIDDEN: student team assignment requires pengurus'; END IF;
  IF p_student_id IS NULL OR p_team_id IS NULL OR p_is_assigned IS NULL THEN RAISE EXCEPTION 'INVALID_ASSIGNMENT'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = p_student_id) THEN RAISE EXCEPTION 'STUDENT_NOT_FOUND'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.teams WHERE id = p_team_id AND status = 'active') THEN RAISE EXCEPTION 'TEAM_NOT_FOUND'; END IF;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  IF p_is_assigned THEN
    INSERT INTO public.student_team_assignments(student_id, team_id, assigned_by)
    VALUES (p_student_id, p_team_id, v_uid)
    ON CONFLICT (student_id, team_id) WHERE unassigned_at IS NULL DO NOTHING
    RETURNING id INTO v_assignment_id;
    IF v_assignment_id IS NULL THEN
      SELECT id INTO v_assignment_id FROM public.student_team_assignments
      WHERE student_id = p_student_id AND team_id = p_team_id AND unassigned_at IS NULL;
      RETURN v_assignment_id;
    END IF;
  ELSE
    UPDATE public.student_team_assignments
    SET unassigned_by = v_uid, unassigned_at = now()
    WHERE student_id = p_student_id AND team_id = p_team_id AND unassigned_at IS NULL
    RETURNING id INTO v_assignment_id;
    IF v_assignment_id IS NULL THEN RETURN NULL; END IF;
  END IF;

  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES (
    CASE WHEN p_is_assigned THEN 'student.team_assigned' ELSE 'student.team_unassigned' END,
    v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), p_student_id::text, 'student',
    CASE WHEN p_is_assigned THEN 'Santri ditetapkan ke tim' ELSE 'Santri dilepas dari tim' END,
    jsonb_build_object('student_id', p_student_id, 'team_id', p_team_id)
  );
  RETURN v_assignment_id;
END;
$$;
REVOKE ALL ON FUNCTION public.assign_student_to_team(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_student_to_team(uuid, uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_student_master(
  p_full_name text,
  p_gender text DEFAULT NULL,
  p_dorm_room text DEFAULT NULL,
  p_halaqah_group text DEFAULT NULL,
  p_profile_id uuid DEFAULT NULL,
  p_team_id uuid DEFAULT NULL
) RETURNS public.students
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.students;
  v_actor_name text;
  v_profile_status text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT app.has_any_role('pengurus') THEN RAISE EXCEPTION 'FORBIDDEN: student master permission required'; END IF;
  IF char_length(btrim(COALESCE(p_full_name, ''))) < 2 OR char_length(btrim(p_full_name)) > 120 THEN RAISE EXCEPTION 'INVALID_STUDENT_NAME'; END IF;
  IF p_gender IS NOT NULL AND p_gender NOT IN ('L', 'P') THEN RAISE EXCEPTION 'INVALID_STUDENT_GENDER'; END IF;
  IF p_dorm_room IS NOT NULL AND char_length(p_dorm_room) > 80 THEN RAISE EXCEPTION 'INVALID_STUDENT_ROOM'; END IF;
  IF p_halaqah_group IS NOT NULL AND char_length(p_halaqah_group) > 100 THEN RAISE EXCEPTION 'INVALID_STUDENT_HALAQAH'; END IF;
  IF p_profile_id IS NOT NULL THEN
    SELECT status INTO v_profile_status FROM public.profiles WHERE id = p_profile_id FOR SHARE;
    IF v_profile_status IS NULL OR v_profile_status NOT IN ('active', 'approved')
       OR NOT EXISTS (
         SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id = ur.role_id
         WHERE ur.user_id = p_profile_id AND ur.revoked_at IS NULL AND r.key = 'santri'
       ) THEN
      RAISE EXCEPTION 'STUDENT_PROFILE_NOT_ELIGIBLE';
    END IF;
    IF EXISTS (SELECT 1 FROM public.students WHERE profile_id = p_profile_id) THEN RAISE EXCEPTION 'STUDENT_PROFILE_ALREADY_LINKED'; END IF;
  END IF;
  IF p_team_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.teams WHERE id = p_team_id AND status = 'active') THEN RAISE EXCEPTION 'TEAM_NOT_FOUND'; END IF;

  INSERT INTO public.students(full_name, gender, dorm_room, halaqah_group, profile_id, created_via)
  VALUES (btrim(p_full_name), p_gender, NULLIF(btrim(p_dorm_room), ''), NULLIF(btrim(p_halaqah_group), ''), p_profile_id, 'manual_roster')
  ON CONFLICT (profile_id) DO NOTHING
  RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'STUDENT_PROFILE_ALREADY_LINKED'; END IF;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('student.created', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, v_row.nis, 'Master santri dibuat', jsonb_build_object('student_id', v_row.id, 'profile_linked', p_profile_id IS NOT NULL));
  IF p_team_id IS NOT NULL THEN PERFORM public.assign_student_to_team(v_row.id, p_team_id, true); END IF;
  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.create_student_master(text, text, text, text, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_student_master(text, text, text, text, uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_student_master(
  p_student_id uuid,
  p_full_name text,
  p_gender text DEFAULT NULL,
  p_dorm_room text DEFAULT NULL,
  p_halaqah_group text DEFAULT NULL,
  p_is_active boolean DEFAULT true
) RETURNS public.students
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.students;
  v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT app.has_any_role('pengurus') THEN RAISE EXCEPTION 'FORBIDDEN: student master permission required'; END IF;
  IF p_student_id IS NULL OR char_length(btrim(COALESCE(p_full_name, ''))) < 2 OR char_length(btrim(p_full_name)) > 120 THEN RAISE EXCEPTION 'INVALID_STUDENT_INPUT'; END IF;
  IF p_gender IS NOT NULL AND p_gender NOT IN ('L', 'P') THEN RAISE EXCEPTION 'INVALID_STUDENT_GENDER'; END IF;
  IF p_dorm_room IS NOT NULL AND char_length(p_dorm_room) > 80 THEN RAISE EXCEPTION 'INVALID_STUDENT_ROOM'; END IF;
  IF p_halaqah_group IS NOT NULL AND char_length(p_halaqah_group) > 100 THEN RAISE EXCEPTION 'INVALID_STUDENT_HALAQAH'; END IF;
  IF p_is_active IS NULL THEN RAISE EXCEPTION 'INVALID_STUDENT_STATUS'; END IF;

  UPDATE public.students
  SET full_name = btrim(p_full_name), gender = p_gender, dorm_room = NULLIF(btrim(p_dorm_room), ''),
      halaqah_group = NULLIF(btrim(p_halaqah_group), ''), is_active = p_is_active
  WHERE id = p_student_id
  RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'STUDENT_NOT_FOUND'; END IF;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('student.updated', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, v_row.nis, 'Data master santri diperbarui', jsonb_build_object('student_id', v_row.id, 'is_active', v_row.is_active));
  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.update_student_master(uuid, text, text, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_student_master(uuid, text, text, text, text, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_academic_term(
  p_code text, p_name text, p_start_date date, p_end_date date
) RETURNS public.academic_terms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.academic_terms;
  v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT app.has_any_role('pengurus') THEN RAISE EXCEPTION 'FORBIDDEN: academic term permission required'; END IF;
  IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date < p_start_date THEN RAISE EXCEPTION 'INVALID_TERM_RANGE'; END IF;
  IF NULLIF(btrim(p_code), '') IS NULL OR NULLIF(btrim(p_name), '') IS NULL THEN RAISE EXCEPTION 'INVALID_TERM_INPUT'; END IF;

  PERFORM pg_advisory_xact_lock(hashtext('academic_terms_range'));
  IF EXISTS (SELECT 1 FROM public.academic_terms WHERE lower(code) = lower(btrim(p_code))) THEN RAISE EXCEPTION 'TERM_CODE_EXISTS'; END IF;
  IF EXISTS (SELECT 1 FROM public.academic_terms WHERE daterange(start_date, end_date, '[]') && daterange(p_start_date, p_end_date, '[]')) THEN RAISE EXCEPTION 'TERM_OVERLAP'; END IF;

  INSERT INTO public.academic_terms(code, name, start_date, end_date)
  VALUES (btrim(p_code), btrim(p_name), p_start_date, p_end_date)
  RETURNING * INTO v_row;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('academic.term_created', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, v_row.code, 'Tahun ajaran dibuat', jsonb_build_object('start_date', p_start_date, 'end_date', p_end_date));
  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.create_academic_term(text, text, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_academic_term(text, text, date, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_academic_term_rubric(p_term_id uuid, p_rubric_schema jsonb)
RETURNS public.academic_terms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.academic_terms;
  v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT app.has_any_role('pengurus') THEN RAISE EXCEPTION 'FORBIDDEN: rubric permission required'; END IF;
  IF p_term_id IS NULL OR jsonb_typeof(p_rubric_schema) IS DISTINCT FROM 'object'
     OR jsonb_typeof(p_rubric_schema -> 'tahfidz') IS DISTINCT FROM 'object'
     OR jsonb_typeof(p_rubric_schema -> 'diniyah') IS DISTINCT FROM 'object'
     OR jsonb_typeof(p_rubric_schema -> 'diniyah' -> 'subjects') IS DISTINCT FROM 'array'
     OR jsonb_typeof(p_rubric_schema -> 'adab') IS DISTINCT FROM 'object'
     OR jsonb_typeof(p_rubric_schema -> 'adab' -> 'aspects') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'INVALID_RUBRIC_SCHEMA';
  END IF;

  UPDATE public.academic_terms
  SET rubric_schema = p_rubric_schema
  WHERE id = p_term_id AND NOT is_locked
  RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'TERM_NOT_FOUND_OR_LOCKED'; END IF;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('academic.term_rubric_updated', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, v_row.code, 'Rubrik semester diperbarui', jsonb_build_object('term_id', p_term_id));
  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.update_academic_term_rubric(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_academic_term_rubric(uuid, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.upsert_wave5_report_card(
  p_student_id uuid, p_term_id uuid, p_tahfidz_data jsonb, p_diniyah_scores jsonb,
  p_adab_scores jsonb, p_attendance_summary jsonb, p_status text DEFAULT 'draft'
) RETURNS public.report_cards
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.report_cards;
  v_actor_name text;
  v_term_locked boolean;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT app.can_access_student_operational_data(p_student_id) THEN RAISE EXCEPTION 'FORBIDDEN: report-card team scope required'; END IF;
  IF p_status IS DISTINCT FROM 'draft' THEN RAISE EXCEPTION 'REPORT_CARD_STATUS_TRANSITION_REQUIRED'; END IF;
  IF p_student_id IS NULL OR p_term_id IS NULL THEN RAISE EXCEPTION 'INVALID_REPORT_CARD'; END IF;
  SELECT is_locked INTO v_term_locked FROM public.academic_terms WHERE id = p_term_id;
  IF v_term_locked IS NULL THEN RAISE EXCEPTION 'TERM_NOT_FOUND'; END IF;
  IF v_term_locked THEN RAISE EXCEPTION 'TERM_LOCKED'; END IF;
  IF jsonb_typeof(COALESCE(p_tahfidz_data, '{}'::jsonb)) <> 'object'
     OR jsonb_typeof(COALESCE(p_diniyah_scores, '[]'::jsonb)) <> 'array'
     OR jsonb_typeof(COALESCE(p_adab_scores, '{}'::jsonb)) <> 'object'
     OR jsonb_typeof(COALESCE(p_attendance_summary, '{}'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION 'INVALID_REPORT_CARD_BLOCK';
  END IF;

  INSERT INTO public.report_cards(student_id, term_id, tahfidz_data, diniyah_scores, adab_scores, attendance_summary, status, drafted_by, updated_by)
  VALUES (p_student_id, p_term_id, COALESCE(p_tahfidz_data, '{}'::jsonb), COALESCE(p_diniyah_scores, '[]'::jsonb), COALESCE(p_adab_scores, '{}'::jsonb), '{}'::jsonb, 'draft', v_uid, v_uid)
  ON CONFLICT (student_id, term_id) DO UPDATE
  SET tahfidz_data = EXCLUDED.tahfidz_data,
      diniyah_scores = EXCLUDED.diniyah_scores,
      adab_scores = EXCLUDED.adab_scores,
      drafted_by = COALESCE(public.report_cards.drafted_by, public.report_cards.updated_by, v_uid),
      updated_by = v_uid,
      updated_at = now()
  WHERE public.report_cards.status = 'draft'
  RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'REPORT_CARD_LOCKED'; END IF;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('academic.report_card_saved', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'report_card', 'Rapor santri disimpan', jsonb_build_object('student_id', p_student_id, 'term_id', p_term_id, 'status', 'draft'));
  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.upsert_wave5_report_card(uuid, uuid, jsonb, jsonb, jsonb, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_wave5_report_card(uuid, uuid, jsonb, jsonb, jsonb, jsonb, text) TO authenticated;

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
    IF v_row.updated_by IS NULL OR v_row.updated_by = v_uid THEN RAISE EXCEPTION 'SELF_REVIEW_FORBIDDEN'; END IF;
  ELSIF v_row.status = 'verified' AND v_row.verified_by IS NULL THEN
    IF v_row.updated_by IS NULL OR v_row.updated_by = v_uid THEN RAISE EXCEPTION 'SELF_REVIEW_FORBIDDEN'; END IF;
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

CREATE OR REPLACE FUNCTION public.publish_wave5_report_card(p_report_card_id uuid)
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
  IF NOT app.has_any_role('pengurus') THEN RAISE EXCEPTION 'FORBIDDEN: report-card publication requires pengurus'; END IF;
  SELECT * INTO v_row FROM public.report_cards WHERE id = p_report_card_id FOR UPDATE;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'REPORT_CARD_NOT_FOUND'; END IF;
  IF v_row.status <> 'verified' OR v_row.verified_by IS NULL THEN RAISE EXCEPTION 'INVALID_REPORT_CARD_TRANSITION'; END IF;
  IF v_row.verified_by = v_uid THEN RAISE EXCEPTION 'SELF_REVIEW_FORBIDDEN'; END IF;

  UPDATE public.report_cards
  SET status = 'published', published_by = v_uid, published_at = COALESCE(published_at, now()), updated_at = now()
  WHERE id = v_row.id
  RETURNING * INTO v_row;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('academic.report_card_published', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), v_row.id::text, 'report_card', 'Rapor dipublikasikan', jsonb_build_object('student_id', v_row.student_id, 'term_id', v_row.term_id));
  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.publish_wave5_report_card(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_wave5_report_card(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_report_card_activity_summaries(p_term_id uuid, p_summaries jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_term public.academic_terms%ROWTYPE;
  v_item jsonb;
  v_summary jsonb;
  v_student_id uuid;
  v_count integer := 0;
  v_rows integer := 0;
  v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF NOT (app.has_any_role('pengurus') OR app.has_any_role('koordinator')) THEN RAISE EXCEPTION 'FORBIDDEN: report-card sync permission required'; END IF;
  IF p_term_id IS NULL OR jsonb_typeof(p_summaries) IS DISTINCT FROM 'array' OR jsonb_array_length(p_summaries) > 2000 THEN RAISE EXCEPTION 'INVALID_REPORT_CARD_ACTIVITY'; END IF;
  SELECT * INTO v_term FROM public.academic_terms WHERE id = p_term_id;
  IF v_term.id IS NULL THEN RAISE EXCEPTION 'TERM_NOT_FOUND'; END IF;
  IF v_term.is_locked THEN RAISE EXCEPTION 'TERM_LOCKED'; END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_summaries) AS rows(value) LOOP
    IF jsonb_typeof(v_item) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'INVALID_REPORT_CARD_ACTIVITY'; END IF;
    BEGIN
      v_student_id := (v_item ->> 'student_id')::uuid;
    EXCEPTION WHEN invalid_text_representation THEN
      RAISE EXCEPTION 'INVALID_REPORT_CARD_ACTIVITY';
    END;
    v_summary := v_item -> 'attendance_summary';
    IF v_student_id IS NULL OR jsonb_typeof(v_summary) IS DISTINCT FROM 'object'
       OR v_summary ->> 'source' IS DISTINCT FROM 'auto_idaroh'
       OR jsonb_typeof(v_summary -> 'present') IS DISTINCT FROM 'number'
       OR jsonb_typeof(v_summary -> 'late') IS DISTINCT FROM 'number'
       OR jsonb_typeof(v_summary -> 'excused') IS DISTINCT FROM 'number'
       OR jsonb_typeof(v_summary -> 'tasks_completed') IS DISTINCT FROM 'number'
       OR jsonb_typeof(v_summary -> 'reports_submitted') IS DISTINCT FROM 'number'
       OR jsonb_typeof(v_summary -> 'violations_count') IS DISTINCT FROM 'number'
       OR jsonb_typeof(v_summary -> 'violations_points') IS DISTINCT FROM 'number' THEN
      RAISE EXCEPTION 'INVALID_REPORT_CARD_ACTIVITY';
    END IF;
    IF (v_summary ->> 'present')::numeric < 0 OR (v_summary ->> 'late')::numeric < 0
       OR (v_summary ->> 'excused')::numeric < 0 OR (v_summary ->> 'tasks_completed')::numeric < 0
       OR (v_summary ->> 'reports_submitted')::numeric < 0
       OR (v_summary ->> 'violations_count')::numeric < 0
       OR (v_summary ->> 'violations_points')::numeric < 0 THEN
      RAISE EXCEPTION 'INVALID_REPORT_CARD_ACTIVITY';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.students s WHERE s.id = v_student_id AND s.is_active AND s.profile_id IS NOT NULL)
       OR NOT app.can_access_student_operational_data(v_student_id) THEN
      RAISE EXCEPTION 'FORBIDDEN: report-card team scope required';
    END IF;

    INSERT INTO public.report_cards(student_id, term_id, attendance_summary, drafted_by, updated_by)
    VALUES (v_student_id, p_term_id, v_summary, v_uid, v_uid)
    ON CONFLICT (student_id, term_id) DO UPDATE
    SET attendance_summary = EXCLUDED.attendance_summary, updated_by = v_uid, updated_at = now()
    WHERE public.report_cards.status = 'draft';
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    v_count := v_count + v_rows;
  END LOOP;

  IF v_count > 0 THEN
    SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
    INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
    VALUES ('academic.report_card_activity_synced', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Pengurus'), p_term_id::text, 'academic_term', 'Rekap aktivitas rapor disinkronkan', jsonb_build_object('term_id', p_term_id, 'rows', v_count));
  END IF;
  RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.save_report_card_activity_summaries(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_report_card_activity_summaries(uuid, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.sync_term_activity_to_report_cards(p_term_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_term public.academic_terms%ROWTYPE;
  v_summaries jsonb;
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
END;
$$;
REVOKE ALL ON FUNCTION public.sync_term_activity_to_report_cards(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_term_activity_to_report_cards(uuid) TO authenticated;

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
  IF NOT EXISTS (SELECT 1 FROM public.academic_terms WHERE id = p_term_id AND NOT is_locked) THEN RAISE EXCEPTION 'TERM_NOT_FOUND_OR_LOCKED'; END IF;
  IF p_scope_team_id IS NULL AND NOT app.has_any_role('pengurus') THEN RAISE EXCEPTION 'TEAM_SCOPE_REQUIRED'; END IF;
  IF p_scope_team_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.teams WHERE id = p_scope_team_id AND status = 'active') THEN RAISE EXCEPTION 'TEAM_NOT_FOUND'; END IF;
  IF p_scope_team_id IS NOT NULL AND NOT app.has_any_role('pengurus') AND NOT app.is_active_team_coordinator(p_scope_team_id) THEN RAISE EXCEPTION 'FORBIDDEN: batch team scope required'; END IF;

  INSERT INTO public.batch_jobs(job_type, term_id, status, created_by, scope_team_id, idempotency_key, updated_at)
  VALUES ('REPORT_CARD_BATCH_PDF', p_term_id, 'queued', v_uid, p_scope_team_id, btrim(p_idempotency_key), now())
  ON CONFLICT (created_by, idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
  RETURNING * INTO v_job;
  IF v_job.id IS NULL THEN
    SELECT * INTO v_job FROM public.batch_jobs WHERE created_by = v_uid AND idempotency_key = btrim(p_idempotency_key) FOR UPDATE;
    IF v_job.term_id IS DISTINCT FROM p_term_id OR v_job.scope_team_id IS DISTINCT FROM p_scope_team_id THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED'; END IF;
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

CREATE OR REPLACE FUNCTION public.save_mutabaah_log_for_date(
  p_student_id uuid, p_log_date date, p_checklist jsonb
) RETURNS public.mutabaah_logs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  v_staff_scope boolean;
  v_backdate_days integer;
  v_row public.mutabaah_logs;
  v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF p_student_id IS NULL OR p_log_date IS NULL OR jsonb_typeof(COALESCE(p_checklist, '{}'::jsonb)) <> 'object' THEN RAISE EXCEPTION 'INVALID_MUTABAAH_LOG'; END IF;
  v_staff_scope := app.can_access_student_operational_data(p_student_id);
  IF NOT v_staff_scope AND NOT (app.has_any_role('santri') AND EXISTS (SELECT 1 FROM public.students WHERE id = p_student_id AND profile_id = v_uid)) THEN
    RAISE EXCEPTION 'FORBIDDEN: student scope required';
  END IF;
  IF v_staff_scope THEN
    SELECT COALESCE((
      SELECT ps.mutabaah_backdate_days FROM public.policy_settings ps
      WHERE ps.status = 'active' AND ps.effective_from <= v_today
      ORDER BY ps.effective_from DESC, ps.created_at DESC LIMIT 1
    ), 30) INTO v_backdate_days;
    IF p_log_date > v_today OR p_log_date < v_today - v_backdate_days THEN RAISE EXCEPTION 'LOG_DATE_OUT_OF_RANGE'; END IF;
  ELSIF p_log_date <> v_today THEN
    RAISE EXCEPTION 'LOG_DATE_OUT_OF_RANGE';
  END IF;

  INSERT INTO public.mutabaah_logs(student_id, log_date, checklist, recorded_by)
  VALUES (p_student_id, p_log_date, COALESCE(p_checklist, '{}'::jsonb), v_uid)
  ON CONFLICT (student_id, log_date) DO UPDATE
  SET checklist = EXCLUDED.checklist, recorded_by = v_uid, updated_at = now()
  RETURNING * INTO v_row;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('mutabaah.log_saved', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Anggota'), v_row.id::text, 'mutabaah_log', 'Log mutabaah disimpan', jsonb_build_object('student_id', p_student_id, 'log_date', p_log_date));
  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.save_mutabaah_log_for_date(uuid, date, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_mutabaah_log_for_date(uuid, date, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_mutabaah_log(p_student_id uuid, p_checklist jsonb)
RETURNS public.mutabaah_logs
LANGUAGE sql
SET search_path = public, pg_temp
AS $$
  SELECT public.save_mutabaah_log_for_date(
    p_student_id,
    (now() AT TIME ZONE 'Asia/Jakarta')::date,
    p_checklist
  );
$$;
REVOKE ALL ON FUNCTION public.save_mutabaah_log(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_mutabaah_log(uuid, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_halaqah_log(
  p_student_id uuid, p_session_date date, p_entry_type text, p_surah_name text,
  p_ayah_from integer, p_ayah_to integer, p_quality_grade text,
  p_tajwid_errors text DEFAULT '', p_notes text DEFAULT ''
) RETURNS public.halaqah_logs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today_wib date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  v_staff_scope boolean;
  v_backdate_days integer;
  v_row public.halaqah_logs;
  v_actor_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF p_student_id IS NULL OR p_session_date IS NULL THEN RAISE EXCEPTION 'INVALID_HALAQAH_SESSION_DATE'; END IF;
  v_staff_scope := app.can_access_student_operational_data(p_student_id);
  IF NOT v_staff_scope AND NOT (app.has_any_role('santri') AND EXISTS (SELECT 1 FROM public.students WHERE id = p_student_id AND profile_id = v_uid)) THEN
    RAISE EXCEPTION 'FORBIDDEN: student scope required';
  END IF;
  IF v_staff_scope THEN
    SELECT COALESCE((
      SELECT ps.halaqah_backdate_days FROM public.policy_settings ps
      WHERE ps.status = 'active' AND ps.effective_from <= v_today_wib
      ORDER BY ps.effective_from DESC, ps.created_at DESC LIMIT 1
    ), 30) INTO v_backdate_days;
    IF p_session_date > v_today_wib OR p_session_date < v_today_wib - v_backdate_days THEN RAISE EXCEPTION 'INVALID_HALAQAH_SESSION_DATE'; END IF;
  ELSIF p_session_date <> v_today_wib THEN
    RAISE EXCEPTION 'INVALID_HALAQAH_SESSION_DATE';
  END IF;
  IF p_entry_type IS NULL OR p_entry_type NOT IN ('ziyadah', 'murojaah') THEN RAISE EXCEPTION 'INVALID_HALAQAH_VALUE'; END IF;
  IF p_quality_grade IS NULL OR p_quality_grade NOT IN ('mumtaz', 'jayyid_jiddan', 'jayyid', 'maqbul', 'needs_review') THEN RAISE EXCEPTION 'INVALID_HALAQAH_VALUE'; END IF;
  IF NULLIF(btrim(p_surah_name), '') IS NULL OR char_length(btrim(p_surah_name)) > 120
     OR p_ayah_from IS NULL OR p_ayah_from < 1 OR p_ayah_to IS NULL OR p_ayah_to < p_ayah_from THEN
    RAISE EXCEPTION 'INVALID_HALAQAH_RANGE';
  END IF;

  INSERT INTO public.halaqah_logs(student_id, session_date, entry_type, surah_name, ayah_from, ayah_to, quality_grade, tajwid_errors, notes, ustadz_id)
  VALUES (p_student_id, p_session_date, p_entry_type, btrim(p_surah_name), p_ayah_from, p_ayah_to, p_quality_grade, COALESCE(p_tajwid_errors, ''), COALESCE(p_notes, ''), CASE WHEN v_staff_scope THEN v_uid ELSE NULL END)
  RETURNING * INTO v_row;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('halaqah.log_saved', v_uid, COALESCE(NULLIF(btrim(v_actor_name), ''), 'Anggota'), v_row.id::text, 'halaqah_log', 'Setoran halaqah dicatat', jsonb_build_object('student_id', p_student_id, 'entry_type', p_entry_type, 'session_date', p_session_date));
  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.save_halaqah_log(uuid, date, text, text, integer, integer, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_halaqah_log(uuid, date, text, text, integer, integer, text, text, text) TO authenticated;

COMMIT;
NOTIFY pgrst, 'reload schema';