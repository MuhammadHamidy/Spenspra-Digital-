-- Migrasi reversible: simpan kalender pendidikan hasil unggahan & tinjauan admin per semester.
CREATE TABLE IF NOT EXISTS kurikulum.academic_calendars (
    id                   VARCHAR(64)  PRIMARY KEY,
    academic_year        VARCHAR(32)  NOT NULL,
    semester             VARCHAR(16)  NOT NULL,
    start_date           VARCHAR(10)  NOT NULL,
    end_date             VARCHAR(10)  NOT NULL,
    school_days_per_week INT          NOT NULL DEFAULT 5,
    source_filename      VARCHAR(255) NOT NULL DEFAULT '',
    source_file_bytes    BYTEA        NULL,
    events_json          JSONB        NOT NULL DEFAULT '[]'::jsonb,
    summary_json         JSONB        NOT NULL DEFAULT '{}'::jsonb,
    status               VARCHAR(32)  NOT NULL DEFAULT 'DRAFT',
    verified_by_id       VARCHAR(128) NOT NULL DEFAULT '',
    verified_by_name     VARCHAR(255) NOT NULL DEFAULT '',
    verified_at          TIMESTAMPTZ  NULL,
    created_by_id        VARCHAR(128) NOT NULL DEFAULT '',
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_kurikulum_academic_calendars_period
    ON kurikulum.academic_calendars (academic_year, UPPER(semester));
