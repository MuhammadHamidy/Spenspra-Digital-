-- ==============================================================================
-- Migration: 20261223000009_add_cp_verification_and_deactivate_ai_seeds.down.sql
-- Database: presdig_kesiswaan
-- Description: Rollback kolom verifikasi CP resmi (data baris CP tidak dihapus).
-- ==============================================================================

DROP INDEX IF EXISTS kurikulum.idx_kurikulum_cp_ref_verification;

ALTER TABLE kurikulum.cp_references
    DROP COLUMN IF EXISTS verified_at,
    DROP COLUMN IF EXISTS verified_by_name,
    DROP COLUMN IF EXISTS verified_by_id,
    DROP COLUMN IF EXISTS source_page,
    DROP COLUMN IF EXISTS verification_status;
