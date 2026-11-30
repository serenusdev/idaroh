BEGIN;

DROP FUNCTION IF EXISTS public.get_guardian_portal_summary(uuid);
DROP FUNCTION IF EXISTS public.get_pocket_balance(uuid);
DROP FUNCTION IF EXISTS public.get_finance_month_summary(date);
DROP FUNCTION IF EXISTS public.verify_tuition_payment(uuid, text, text, uuid);
DROP FUNCTION IF EXISTS public.submit_tuition_payment(uuid, date, numeric, uuid);
DROP FUNCTION IF EXISTS public.record_pocket_transaction(uuid, text, numeric, text, uuid);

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
    )
  );

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.stored_files WHERE folder_category = 'finance') THEN
    RAISE EXCEPTION 'CANNOT_ROLLBACK_WAVE8_FINANCE_FILES_EXIST';
  END IF;
END;
$$;

DROP POLICY IF EXISTS tuition_payments_read_scope ON public.tuition_payments;
DROP POLICY IF EXISTS student_pocket_ledger_read_scope ON public.student_pocket_ledger;
DROP TABLE IF EXISTS public.tuition_payments;
DROP TABLE IF EXISTS public.student_pocket_ledger;

ALTER TABLE public.stored_files DROP CONSTRAINT IF EXISTS stored_files_folder_category_check;
ALTER TABLE public.stored_files
  ADD CONSTRAINT stored_files_folder_category_check
  CHECK (folder_category IN ('avatars', 'reports', 'resources', 'raw-imports', 'rapor', 'backups', 'violations', 'facilities', 'health'));

COMMIT;
NOTIFY pgrst, 'reload schema';