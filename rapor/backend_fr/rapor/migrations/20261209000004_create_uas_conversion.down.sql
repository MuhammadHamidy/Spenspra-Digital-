-- ==============================================================================
-- Migration: 20261209000004_create_uas_conversion.down.sql
-- Description: Menghapus tabel konfigurasi konversi UAS dan kolom konversi di grade_details.
-- ==============================================================================

DROP TABLE IF EXISTS uas_conversion_configs;

ALTER TABLE grade_details
    DROP COLUMN IF EXISTS is_converted;

ALTER TABLE grade_details
    DROP COLUMN IF EXISTS raw_score;
