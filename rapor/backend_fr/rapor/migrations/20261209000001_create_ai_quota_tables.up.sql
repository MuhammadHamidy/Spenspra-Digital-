-- ==============================================================================
-- Migration: 20261209000001_create_ai_quota_tables.up.sql
-- Description: Pencatatan pemakaian token AI riil & kuota berbobot poin
--              (bulanan & harian) serta override oleh Admin/Wakakur.
-- ==============================================================================

CREATE SCHEMA IF NOT EXISTS kurikulum;

CREATE TABLE IF NOT EXISTS kurikulum.ai_usage_log (
    id           VARCHAR(64)  PRIMARY KEY,
    guru_id      VARCHAR(100) NOT NULL,
    sesi_id      VARCHAR(64)  NULL,
    aksi         VARCHAR(40)  NOT NULL,
    model        VARCHAR(80)  NOT NULL DEFAULT '',
    token_masuk  INT          NOT NULL DEFAULT 0,
    token_keluar INT          NOT NULL DEFAULT 0,
    poin         INT          NOT NULL DEFAULT 0,
    status       VARCHAR(20)  NOT NULL DEFAULT 'reserved',
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_log_guru_status_time
    ON kurikulum.ai_usage_log (guru_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_usage_log_sesi
    ON kurikulum.ai_usage_log (sesi_id);

CREATE TABLE IF NOT EXISTS kurikulum.ai_quota_overrides (
    id             VARCHAR(64)  PRIMARY KEY,
    guru_id        VARCHAR(100) NULL,
    monthly_points INT          NOT NULL,
    daily_points   INT          NOT NULL,
    expires_at     TIMESTAMPTZ  NULL,
    reason         TEXT         NOT NULL DEFAULT '',
    updated_by     VARCHAR(100) NOT NULL DEFAULT '',
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_quota_overrides_guru
    ON kurikulum.ai_quota_overrides (guru_id, expires_at);
