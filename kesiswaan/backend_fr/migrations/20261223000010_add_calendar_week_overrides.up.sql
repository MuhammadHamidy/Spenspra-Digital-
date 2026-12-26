-- ==============================================================================
-- Migration: 20261223000010_add_calendar_week_overrides.up.sql
-- Database: presdig_kesiswaan
-- Description: Menambahkan override manual per minggu (efektif/tidak efektif)
--              dan alasan override oleh admin pada kurikulum.academic_calendars.
-- ==============================================================================

ALTER TABLE kurikulum.academic_calendars
    ADD COLUMN IF NOT EXISTS week_overrides_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS week_override_reasons_json JSONB NOT NULL DEFAULT '{}'::jsonb;
