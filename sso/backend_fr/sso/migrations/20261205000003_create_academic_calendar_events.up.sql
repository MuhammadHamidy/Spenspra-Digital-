CREATE TABLE IF NOT EXISTS academic_calendar_events (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category VARCHAR(32) NOT NULL DEFAULT 'KEGIATAN',
    audience VARCHAR(32) NOT NULL DEFAULT 'ALL',
    start_date VARCHAR(10) NOT NULL,
    end_date VARCHAR(10) NOT NULL,
    start_time VARCHAR(5) NOT NULL DEFAULT '',
    end_time VARCHAR(5) NOT NULL DEFAULT '',
    is_all_day BOOLEAN NOT NULL DEFAULT TRUE,
    location VARCHAR(255) NOT NULL DEFAULT '',
    academic_year VARCHAR(32) NOT NULL DEFAULT '',
    semester VARCHAR(16) NOT NULL DEFAULT '',
    created_by_id VARCHAR(128) NOT NULL DEFAULT '',
    created_by_name VARCHAR(255) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_academic_calendar_dates
    ON academic_calendar_events (start_date, end_date);

CREATE INDEX IF NOT EXISTS idx_academic_calendar_cat_aud
    ON academic_calendar_events (category, audience);
