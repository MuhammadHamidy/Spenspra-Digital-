CREATE SCHEMA IF NOT EXISTS kurikulum;

CREATE TABLE IF NOT EXISTS kurikulum.document_assignments (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    academic_year VARCHAR(32) NOT NULL DEFAULT '',
    semester VARCHAR(16) NOT NULL DEFAULT '1',
    required_doc_types JSONB NOT NULL DEFAULT '[]'::jsonb,
    target_scope VARCHAR(32) NOT NULL DEFAULT 'ALL_TEACHERS',
    target_teacher_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    subject_code VARCHAR(64) NOT NULL DEFAULT '',
    grade_level VARCHAR(16) NOT NULL DEFAULT '',
    due_date TIMESTAMPTZ NOT NULL,
    require_published BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by_sso_id VARCHAR(128) NOT NULL DEFAULT '',
    created_by_name VARCHAR(255) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kurikulum_assign_period
    ON kurikulum.document_assignments (academic_year, semester, is_active, due_date);

CREATE TABLE IF NOT EXISTS kurikulum.assignment_reminders (
    id VARCHAR(64) PRIMARY KEY,
    assignment_id VARCHAR(64) NOT NULL REFERENCES kurikulum.document_assignments(id) ON DELETE CASCADE,
    teacher_sso_id VARCHAR(128) NOT NULL DEFAULT '',
    teacher_name VARCHAR(255) NOT NULL DEFAULT '',
    teacher_phone VARCHAR(64) NOT NULL DEFAULT '',
    missing_doc_types JSONB NOT NULL DEFAULT '[]'::jsonb,
    message TEXT NOT NULL DEFAULT '',
    channel VARCHAR(32) NOT NULL DEFAULT 'IN_APP',
    wa_status VARCHAR(32) NOT NULL DEFAULT 'SKIPPED',
    wa_error TEXT NOT NULL DEFAULT '',
    sent_by_sso_id VARCHAR(128) NOT NULL DEFAULT '',
    sent_by_name VARCHAR(255) NOT NULL DEFAULT '',
    sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_kurikulum_reminders_assign
    ON kurikulum.assignment_reminders (assignment_id, sent_at DESC);

CREATE INDEX IF NOT EXISTS idx_kurikulum_reminders_teacher
    ON kurikulum.assignment_reminders (teacher_sso_id, read_at, sent_at DESC);
