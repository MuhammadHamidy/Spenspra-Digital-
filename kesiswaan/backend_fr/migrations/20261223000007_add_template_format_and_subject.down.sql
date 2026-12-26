-- Rollback migrasi: hapus index dan kolom file_format/subject_code.
DROP INDEX IF EXISTS kurikulum.idx_doc_templates_type_subject;
ALTER TABLE kurikulum.document_templates
    DROP COLUMN IF EXISTS subject_code,
    DROP COLUMN IF EXISTS file_format;
