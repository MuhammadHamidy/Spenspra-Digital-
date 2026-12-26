-- ==============================================================================
-- Migration: 20261223000009_add_cp_verification_and_deactivate_ai_seeds.up.sql
-- Database: presdig_kesiswaan
-- Description: Opsi 1 Verifikasi CP Resmi:
--              1. Menambahkan kolom status verifikasi, nomor halaman sumber, dan jejak verifikator.
--              2. Menonaktifkan (tanpa menghapus) seluruh CP seed buatan AI dan menandai 'belum_diverifikasi'.
--              3. Menandai sesi/rancangan lama yang sudah memakai CP lama sebagai 'perlu diperiksa'
--                 dan memindahkan status disetujui/dibuat ke 'perlu_dibuat_ulang'.
-- ==============================================================================

ALTER TABLE kurikulum.cp_references
    ADD COLUMN IF NOT EXISTS verification_status VARCHAR(32) NOT NULL DEFAULT 'belum_diverifikasi',
    ADD COLUMN IF NOT EXISTS source_page         VARCHAR(64) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS verified_by_id      VARCHAR(100) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS verified_by_name    VARCHAR(200) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS verified_at         TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_kurikulum_cp_ref_verification
    ON kurikulum.cp_references (verification_status, is_active);

-- Nonaktifkan seluruh baris CP lama buatan AI (JANGAN dihapus).
UPDATE kurikulum.cp_references
SET is_active = FALSE,
    verification_status = 'belum_diverifikasi',
    updated_at = NOW();

-- Tandai sesi perangkat ajar lama yang sudah memuat CP lama sebagai 'perlu diperiksa'.
UPDATE kurikulum.ai_sessions
SET draft_values_json = COALESCE(draft_values_json, '{}'::jsonb) || jsonb_build_object(
        'cp_needs_review', TRUE,
        'derivatives_need_rebuild', TRUE,
        'review_note', 'CP lama belum diverifikasi. Perlu diperiksa dan menunggu CP resmi terverifikasi sebelum membuat dokumen.'
    ),
    stage = CASE
        WHEN LOWER(stage) IN ('disetujui', 'dibuat') THEN 'perlu_dibuat_ulang'
        ELSE stage
    END,
    updated_at = NOW()
WHERE draft_values_json IS NOT NULL
  AND jsonb_typeof(draft_values_json->'cp') = 'object'
  AND (
      COALESCE(draft_values_json->'cp'->>'status', '') = 'found'
      OR BTRIM(COALESCE(draft_values_json->'cp'->>'text', '')) <> ''
  );
