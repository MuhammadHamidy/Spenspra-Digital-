ALTER TABLE kurikulum.academic_calendars
    DROP COLUMN IF EXISTS week_override_reasons_json,
    DROP COLUMN IF EXISTS week_overrides_json;
