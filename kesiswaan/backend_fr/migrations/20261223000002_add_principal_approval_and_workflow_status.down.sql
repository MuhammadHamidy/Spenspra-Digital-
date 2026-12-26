-- ==============================================================================
-- Migration: 20261223000002_add_principal_approval_and_workflow_status.down.sql
-- Database: presdig_kesiswaan
-- Description: Membatalkan kolom siklus status & persetujuan Kepala Sekolah
--              tanpa menghapus data perangkat ajar lama.
-- ==============================================================================

DROP INDEX IF EXISTS kurikulum.idx_kurikulum_docs_principal_status;

ALTER TABLE kurikulum.teaching_documents
    DROP COLUMN IF EXISTS principal_note,
    DROP COLUMN IF EXISTS principal_signature_code,
    DROP COLUMN IF EXISTS principal_approved_at,
    DROP COLUMN IF EXISTS principal_approved_nip,
    DROP COLUMN IF EXISTS principal_approved_name,
    DROP COLUMN IF EXISTS principal_approved_by,
    DROP COLUMN IF EXISTS principal_approval_status,
    DROP COLUMN IF EXISTS teacher_approved_at,
    DROP COLUMN IF EXISTS workflow_stage;
