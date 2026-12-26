-- ==============================================================================
-- Migration: 20261223000002_add_principal_approval_and_workflow_status.up.sql
-- Database: presdig_kesiswaan
-- Description: Menambahkan kolom siklus status ketat (draf/disetujui/final/tersimpan)
--              serta persetujuan & tanda tangan elektronik Kepala Sekolah.
--              Tidak menghapus atau merusak data perangkat ajar lama.
-- ==============================================================================

ALTER TABLE kurikulum.teaching_documents
    ADD COLUMN IF NOT EXISTS workflow_stage            VARCHAR(32)  NOT NULL DEFAULT 'draf',
    ADD COLUMN IF NOT EXISTS teacher_approved_at       TIMESTAMPTZ  NULL,
    ADD COLUMN IF NOT EXISTS principal_approval_status VARCHAR(32)  NOT NULL DEFAULT 'PENDING',
    ADD COLUMN IF NOT EXISTS principal_approved_by     VARCHAR(100) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS principal_approved_name   VARCHAR(200) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS principal_approved_nip    VARCHAR(100) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS principal_approved_at     TIMESTAMPTZ  NULL,
    ADD COLUMN IF NOT EXISTS principal_signature_code  VARCHAR(128) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS principal_note            TEXT         NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_kurikulum_docs_principal_status
    ON kurikulum.teaching_documents (principal_approval_status, workflow_stage, doc_type);
