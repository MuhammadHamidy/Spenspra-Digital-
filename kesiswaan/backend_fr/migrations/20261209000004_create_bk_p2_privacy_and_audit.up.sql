-- ==============================================================================
-- Migration: 20261209000004_create_bk_p2_privacy_and_audit.up.sql
-- Database: presdig_kesiswaan
-- Description: Audit log akses data sensitif BK, persetujuan privasi sesi AI,
--              dan penanda anonimisasi kebijakan retensi data BK.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS bk_access_audit_logs (
    id            VARCHAR(64)  PRIMARY KEY,
    actor_sso_id  VARCHAR(100) NOT NULL,
    actor_role    VARCHAR(50)  NOT NULL,
    action        VARCHAR(60)  NOT NULL,
    resource_type VARCHAR(40)  NOT NULL,
    resource_id   VARCHAR(64)  NOT NULL DEFAULT '',
    ip_address    VARCHAR(64)  NOT NULL DEFAULT '',
    user_agent    VARCHAR(255) NOT NULL DEFAULT '',
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bk_audit_actor_created
    ON bk_access_audit_logs (actor_sso_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bk_audit_resource_created
    ON bk_access_audit_logs (resource_type, resource_id, created_at DESC);

ALTER TABLE bk_ai_sessions
    ADD COLUMN IF NOT EXISTS consent_accepted_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS anonymized_at TIMESTAMPTZ NULL;
