REVOKE EXECUTE ON FUNCTION app.refresh_attendance_effective(date) FROM service_role;

NOTIFY pgrst, 'reload schema';
