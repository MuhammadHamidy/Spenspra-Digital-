-- ==============================================================================
-- Migration: 20261223000001_create_cp_references_and_document_meetings.down.sql
-- Database: presdig_kesiswaan
-- Description: Membatalkan migrasi tabel cp_references & document_meetings
--              tanpa menyentuh data perangkat ajar lama.
-- ==============================================================================

DROP TABLE IF EXISTS kurikulum.document_meetings;
DROP TABLE IF EXISTS kurikulum.cp_references;
