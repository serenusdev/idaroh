BEGIN;

-- Preserve the new tables, Drive metadata relationships, gate-pass scope policies,
-- and all audit history. Dropping those objects or restoring the old gate-pass grants
-- could expose private records or discard evidence after an application rollback.
DROP FUNCTION IF EXISTS public.create_student_violation(uuid, text, text, text, uuid);
DROP FUNCTION IF EXISTS public.update_student_violation(uuid, text, text);
DROP FUNCTION IF EXISTS public.create_facility_asset(text, text, text, uuid, integer);
DROP FUNCTION IF EXISTS public.update_facility_asset(uuid, text, text, integer);
DROP FUNCTION IF EXISTS public.create_facility_ticket(text, text, text, text, text, uuid, uuid, uuid);
DROP FUNCTION IF EXISTS public.update_facility_ticket(uuid, text, text);

COMMIT;
NOTIFY pgrst, 'reload schema';