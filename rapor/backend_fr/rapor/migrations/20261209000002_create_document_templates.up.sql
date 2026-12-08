-- ==============================================================================
-- Migration: 20261209000002_create_document_templates.up.sql
-- Description: Template DOCX sekolah, skema kolom terdeteksi, dan keterkaitan
--              dokumen perangkat ajar dengan template (kompatibel ke belakang).
-- ==============================================================================

CREATE SCHEMA IF NOT EXISTS kurikulum;

CREATE TABLE IF NOT EXISTS kurikulum.document_templates (
    id                VARCHAR(64)  PRIMARY KEY,
    name              VARCHAR(200) NOT NULL,
    doc_type          VARCHAR(40)  NOT NULL,
    description       TEXT         NOT NULL DEFAULT '',
    template_mode     VARCHAR(32)  NOT NULL DEFAULT 'placeholder',
    source_file_name  VARCHAR(255) NOT NULL DEFAULT '',
    source_size_bytes BIGINT       NOT NULL DEFAULT 0,
    source_sha256     VARCHAR(64)  NOT NULL DEFAULT '',
    source_docx_bytes BYTEA        NULL,
    schema_json       JSONB        NOT NULL DEFAULT '{}'::jsonb,
    status            VARCHAR(20)  NOT NULL DEFAULT 'DRAFT',
    version           INT          NOT NULL DEFAULT 1,
    is_default        BOOLEAN      NOT NULL DEFAULT FALSE,
    created_by        VARCHAR(100) NOT NULL DEFAULT '',
    updated_by        VARCHAR(100) NOT NULL DEFAULT '',
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_doc_templates_type_status
    ON kurikulum.document_templates (doc_type, status, is_default);

ALTER TABLE kurikulum.teaching_documents
    ADD COLUMN IF NOT EXISTS template_id          VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS template_version     INT         NULL,
    ADD COLUMN IF NOT EXISTS template_values_json JSONB       NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_kurikulum_docs_template
    ON kurikulum.teaching_documents (template_id);
