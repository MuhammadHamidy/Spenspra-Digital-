-- ==============================================================================
-- Migration: 20261209000002_create_document_templates.down.sql
-- Description: Rollback tabel template DOCX sekolah dan kolom template dokumen.
-- ==============================================================================

DROP INDEX IF EXISTS kurikulum.idx_kurikulum_docs_template;

ALTER TABLE kurikulum.teaching_documents
    DROP COLUMN IF EXISTS template_values_json,
    DROP COLUMN IF EXISTS template_version,
    DROP COLUMN IF EXISTS template_id;

DROP TABLE IF EXISTS kurikulum.document_templates;
