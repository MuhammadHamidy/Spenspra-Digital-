-- ==============================================================================
-- Migration: 20261223000001_add_calendar_is_non_effective.up.sql
-- Database: presdig_sso
-- Description: Menambahkan kolom is_non_effective (mengurangi hari efektif ya/tidak)
--              pada tabel academic_calendar_events. Default TRUE hanya untuk LIBUR.
-- ==============================================================================

ALTER TABLE academic_calendar_events
    ADD COLUMN IF NOT EXISTS is_non_effective BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE academic_calendar_events
SET is_non_effective = TRUE
WHERE UPPER(category) = 'LIBUR';
