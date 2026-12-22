-- HOTFIX: the public cron wrapper executes app.refresh_attendance_effective(date)
-- under the service-role request, so the underlying function needs the same grant.
GRANT EXECUTE ON FUNCTION app.refresh_attendance_effective(date) TO service_role;

NOTIFY pgrst, 'reload schema';
