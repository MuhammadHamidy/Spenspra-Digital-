-- ==============================================================================
-- Migration: 20261209000003_create_ai_sessions.up.sql
-- Description: Sesi percakapan konsultatif AI dan draf pengisian nilai
--              kolom template perangkat pembelajaran per dokumen.
-- ==============================================================================

CREATE SCHEMA IF NOT EXISTS kurikulum;

CREATE TABLE IF NOT EXISTS kurikulum.ai_sessions (
    id                VARCHAR(64)  PRIMARY KEY,
    guru_id           VARCHAR(100) NOT NULL,
    guru_name         VARCHAR(200) NOT NULL DEFAULT '',
    document_id       VARCHAR(64)  NULL,
    template_id       VARCHAR(64)  NULL,
    doc_type          VARCHAR(40)  NOT NULL DEFAULT 'MODUL_AJAR',
    academic_year     VARCHAR(20)  NOT NULL DEFAULT '',
    semester          VARCHAR(20)  NOT NULL DEFAULT '',
    subject_code      VARCHAR(40)  NOT NULL DEFAULT '',
    subject_name      VARCHAR(200) NOT NULL DEFAULT '',
    grade_level       VARCHAR(20)  NOT NULL DEFAULT '',
    class_targets     VARCHAR(255) NOT NULL DEFAULT '',
    topic             VARCHAR(255) NOT NULL DEFAULT '',
    stage             VARCHAR(32)  NOT NULL DEFAULT 'brainstorm',
    messages_json     JSONB        NOT NULL DEFAULT '[]'::jsonb,
    decisions_json    JSONB        NOT NULL DEFAULT '{}'::jsonb,
    draft_values_json JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_sessions_guru_updated
    ON kurikulum.ai_sessions (guru_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_sessions_doc
    ON kurikulum.ai_sessions (document_id);
