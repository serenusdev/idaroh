-- DB-01: role validation must follow public.roles, including wali_santri.
-- Wave 5.3: attendance classification and policy version must come from the active policy.

BEGIN;

CREATE OR REPLACE FUNCTION app.admin_set_user_roles(
  p_target_user_id uuid,
  p_admin_id uuid,
  p_role_keys text[],
  p_member_type text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_keys text[];
  v_key text;
  v_role_id uuid;
  v_actor_name text;
  v_now timestamptz := now();
  v_target_is_super boolean;
  v_other_super_admin integer;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Akses ditolak.');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id AND r.key = 'super_admin'
    JOIN public.profiles p ON p.id = ur.user_id AND p.status = 'active'
    WHERE ur.user_id = p_admin_id AND ur.revoked_at IS NULL
  ) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Pemanggil bukan super_admin aktif.');
  END IF;
  IF p_role_keys IS NULL OR cardinality(p_role_keys) = 0 THEN
    RETURN jsonb_build_object('success', false, 'message', 'Minimal satu peran wajib dipertahankan.');
  END IF;

  SELECT array_agg(DISTINCT lower(trim(k)) ORDER BY lower(trim(k)))
    INTO v_keys
  FROM unnest(p_role_keys) AS input(k)
  WHERE trim(k) <> '';
  IF v_keys IS NULL OR cardinality(v_keys) = 0 THEN
    RETURN jsonb_build_object('success', false, 'message', 'Daftar peran tidak valid.');
  END IF;

  -- The role catalog is the source of truth. This deliberately avoids a hardcoded allowlist.
  IF EXISTS (
    SELECT 1
    FROM unnest(v_keys) AS requested(key)
    WHERE NOT EXISTS (SELECT 1 FROM public.roles r WHERE r.key = requested.key)
  ) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Terdapat peran yang tidak dikenal.');
  END IF;
  IF 'wali_santri' = ANY(v_keys) AND cardinality(v_keys) > 1 THEN
    RETURN jsonb_build_object('success', false, 'message', 'Peran wali_santri harus berdiri sendiri.');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id AND r.key = 'super_admin'
    WHERE ur.user_id = p_target_user_id AND ur.revoked_at IS NULL
  ) INTO v_target_is_super;

  IF 'super_admin' = ANY(v_keys) AND NOT v_target_is_super THEN
    RETURN jsonb_build_object('success', false, 'message', 'Peran super_admin tidak dapat ditambahkan dari jalur ini.');
  END IF;
  IF v_target_is_super AND NOT ('super_admin' = ANY(v_keys)) THEN
    SELECT count(*) INTO v_other_super_admin
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id AND r.key = 'super_admin'
    JOIN public.profiles p ON p.id = ur.user_id AND p.status = 'active'
    WHERE ur.revoked_at IS NULL AND ur.user_id <> p_target_user_id;
    IF v_other_super_admin = 0 THEN
      RETURN jsonb_build_object('success', false, 'message', 'Harus tetap ada minimal satu super_admin aktif.');
    END IF;
  END IF;
  IF p_member_type IS NOT NULL AND p_member_type NOT IN ('santri', 'ustadz', 'pengurus', 'yayasan', 'lainnya') THEN
    RETURN jsonb_build_object('success', false, 'message', 'Kategori anggota tidak valid.');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_target_user_id) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Pengguna tidak ditemukan.');
  END IF;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = p_admin_id;
  UPDATE public.user_roles ur
  SET revoked_at = v_now, revoked_by = p_admin_id, reason = 'Role set diperbarui oleh administrator'
  FROM public.roles r
  WHERE ur.user_id = p_target_user_id AND ur.role_id = r.id AND ur.revoked_at IS NULL AND NOT (r.key = ANY(v_keys));

  FOREACH v_key IN ARRAY v_keys LOOP
    SELECT id INTO v_role_id FROM public.roles WHERE key = v_key;
    UPDATE public.user_roles
    SET revoked_at = NULL, revoked_by = NULL, reason = NULL, granted_by = p_admin_id
    WHERE user_id = p_target_user_id AND role_id = v_role_id;
    IF NOT FOUND THEN
      INSERT INTO public.user_roles (user_id, role_id, granted_by)
      VALUES (p_target_user_id, v_role_id, p_admin_id);
    END IF;
  END LOOP;

  UPDATE public.profiles
  SET member_type = COALESCE(p_member_type, member_type), updated_at = v_now
  WHERE id = p_target_user_id;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('iam.roles_replaced', p_admin_id, COALESCE(v_actor_name, p_admin_id::text), p_target_user_id::text, 'Role pengguna', 'Set role aktif diperbarui.', jsonb_build_object('roles', v_keys));

  RETURN jsonb_build_object('success', true, 'message', 'Role pengguna berhasil diperbarui.', 'roles', to_jsonb(v_keys));
END;
$$;

CREATE OR REPLACE FUNCTION app.classify_checkin_time(p_time time)
RETURNS TABLE(
  classification public.attendance_classification_type,
  minutes_after integer,
  policy_version_id text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, app, pg_temp
AS $$
  SELECT c.classification, c.minutes_after, policy.id
  FROM public.policy_settings policy
  CROSS JOIN LATERAL app.classify_checkin_time(
    p_time, policy.attendance_cutoff_time, policy.attendance_grace_cutoff_time
  ) c
  WHERE policy.status = 'active'
    AND policy.effective_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date
  ORDER BY policy.effective_from DESC, policy.created_at DESC
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION app.classify_checkin_time(time) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION app.classify_checkin_time(time) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION app.wave5_3_classify_time(p_time time)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, app, pg_temp
AS $$
  SELECT COALESCE(
    (
      SELECT jsonb_build_object(
        'status', CASE WHEN c.classification = 'late' THEN 'late' ELSE 'present' END,
        'classification', c.classification,
        'late_minutes', CASE WHEN c.classification = 'late' THEN GREATEST(1, c.minutes_after) ELSE 0 END,
        'policy_version_id', c.policy_version_id
      )
      FROM app.classify_checkin_time(p_time) c
    ),
    jsonb_build_object('status', 'policy_unavailable', 'classification', NULL, 'late_minutes', 0, 'policy_version_id', NULL)
  );
$$;
REVOKE ALL ON FUNCTION app.wave5_3_classify_time(time) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.wave5_3_classify_time(time) TO service_role, authenticated;

CREATE OR REPLACE FUNCTION public.check_in_attendance(p_client_meta jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_now_wib timestamp := (now() AT TIME ZONE 'Asia/Jakarta');
  v_today_wib date := v_now_wib::date;
  v_classification public.attendance_classification_type;
  v_status text;
  v_late_minutes integer;
  v_policy_version_id text;
  v_record public.attendance_records%ROWTYPE;
  v_profile_name text;
BEGIN
  IF v_uid IS NULL OR NOT app.is_active_member() THEN
    RETURN jsonb_build_object('success', false, 'code', 'UNAUTHORIZED', 'message', 'Sesi tidak valid atau akun tidak aktif.');
  END IF;
  IF NOT app.is_operational_day(v_today_wib) THEN
    RETURN jsonb_build_object('success', false, 'code', 'ATT_NON_OPERATIONAL_DAY', 'message', 'Hari ini bukan hari operasional presensi.');
  END IF;
  IF EXISTS (SELECT 1 FROM public.attendance_records WHERE user_id = v_uid AND attendance_date = v_today_wib) THEN
    RETURN jsonb_build_object('success', false, 'code', 'ALREADY_CHECKED_IN_TODAY', 'already_checked_in', true, 'message', 'ALREADY_CHECKED_IN_TODAY');
  END IF;

  SELECT c.classification, c.minutes_after, c.policy_version_id
    INTO v_classification, v_late_minutes, v_policy_version_id
  FROM app.classify_checkin_time(v_now_wib::time) c;
  IF v_policy_version_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'code', 'ATT_POLICY_UNAVAILABLE', 'message', 'Kebijakan presensi aktif belum tersedia.');
  END IF;
  v_status := CASE WHEN v_classification = 'late' THEN 'late' ELSE 'present' END;
  IF v_classification <> 'late' THEN v_late_minutes := 0; END IF;

  INSERT INTO public.attendance_records (
    user_id, attendance_date, checked_in_at, classification, status, late_minutes,
    minutes_after_deadline, policy_version_id, client_meta
  ) VALUES (
    v_uid, v_today_wib, now(), v_classification, v_status, v_late_minutes,
    v_late_minutes, v_policy_version_id, COALESCE(p_client_meta, '{}'::jsonb)
  )
  ON CONFLICT (user_id, attendance_date) DO NOTHING
  RETURNING * INTO v_record;

  IF v_record.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'code', 'ALREADY_CHECKED_IN_TODAY', 'already_checked_in', true, 'message', 'ALREADY_CHECKED_IN_TODAY');
  END IF;

  SELECT full_name INTO v_profile_name FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.audit_logs(event_name, actor_id, actor_name, target_id, target_label, action_detail, payload)
  VALUES ('attendance.checked_in', v_uid, COALESCE(v_profile_name, 'Unknown'), v_record.id::text, 'attendance_record', 'Presensi dicatat oleh RPC WIB berbasis policy_settings.', jsonb_build_object('attendance_date', v_today_wib, 'status', v_status, 'classification', v_classification, 'late_minutes', v_late_minutes, 'policy_version_id', v_policy_version_id));

  RETURN jsonb_build_object('success', true, 'code', 'CHECKED_IN', 'already_checked_in', false, 'id', v_record.id, 'status', v_status, 'classification', v_classification, 'late_minutes', v_late_minutes, 'checked_in_at', v_record.checked_in_at, 'message', 'Presensi berhasil dicatat berdasarkan jam server WIB.');
END;
$$;
REVOKE ALL ON FUNCTION public.check_in_attendance(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_in_attendance(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_user_roles(
  p_target_user_id uuid,
  p_admin_id uuid,
  p_role_keys text[],
  p_member_type text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path = public, app, pg_temp
AS $$
  SELECT app.admin_set_user_roles(p_target_user_id, p_admin_id, p_role_keys, p_member_type);
$$;
REVOKE ALL ON FUNCTION public.admin_set_user_roles(uuid, uuid, text[], text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_user_roles(uuid, uuid, text[], text) TO service_role;

COMMIT;
NOTIFY pgrst, 'reload schema';
