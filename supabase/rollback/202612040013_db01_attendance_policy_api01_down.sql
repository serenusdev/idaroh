-- Rollback is intentionally explicit: restore is not automated because the previous function
-- bodies are deployment-specific. Re-apply the preceding migration set to restore them.
BEGIN;
DROP FUNCTION IF EXISTS app.classify_checkin_time(time);
COMMIT;
