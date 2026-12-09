-- ==============================================================================
-- Down Migration: 20261209000004_create_bk_p2_privacy_and_audit.down.sql
-- ==============================================================================

ALTER TABLE bk_ai_sessions
    DROP COLUMN IF EXISTS anonymized_at,
    DROP COLUMN IF EXISTS consent_accepted_at;

DROP INDEX IF EXISTS idx_bk_audit_resource_created;
DROP INDEX IF EXISTS idx_bk_audit_actor_created;
DROP TABLE IF EXISTS bk_access_audit_logs;
