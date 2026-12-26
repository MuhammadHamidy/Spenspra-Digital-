-- Migrasi reversible: dukung format template DOCX/XLSX dan template khusus per mata pelajaran.
ALTER TABLE kurikulum.document_templates
    ADD COLUMN IF NOT EXISTS file_format VARCHAR(16) NOT NULL DEFAULT 'docx',
    ADD COLUMN IF NOT EXISTS subject_code VARCHAR(100) NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_doc_templates_type_subject
    ON kurikulum.document_templates (UPPER(doc_type), UPPER(subject_code), UPPER(status), is_default DESC);
