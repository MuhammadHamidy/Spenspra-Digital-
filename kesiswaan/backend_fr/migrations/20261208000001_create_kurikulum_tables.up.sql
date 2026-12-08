-- ==============================================================================
-- Migration: 20261208000001_create_kurikulum_tables.up.sql
-- Database: presdig_kesiswaan
-- Description: Pemindahan schema kurikulum (perangkat pembelajaran guru,
--              penugasan dokumen, dan pengingat) ke database Kesiswaan.
-- ==============================================================================

CREATE SCHEMA IF NOT EXISTS kurikulum;

CREATE TABLE IF NOT EXISTS kurikulum.teaching_documents (
    id                  VARCHAR(64)  PRIMARY KEY,
    academic_year       VARCHAR(20)  NOT NULL DEFAULT '2026/2027',
    semester            VARCHAR(20)  NOT NULL DEFAULT 'GANJIL',
    subject_code        VARCHAR(100) NOT NULL,
    subject_name        VARCHAR(200) NOT NULL DEFAULT '',
    grade_level         VARCHAR(20)  NOT NULL DEFAULT '7',
    class_targets       TEXT         NOT NULL DEFAULT '',
    teacher_sso_id      VARCHAR(100) NOT NULL,
    teacher_name        VARCHAR(200) NOT NULL DEFAULT '',
    doc_type            VARCHAR(30)  NOT NULL DEFAULT 'RPP',
    title               VARCHAR(255) NOT NULL,
    content_json        JSONB        NOT NULL DEFAULT '{}'::jsonb,
    exported_file_path  TEXT         NOT NULL DEFAULT '',
    status              VARCHAR(20)  NOT NULL DEFAULT 'DRAFT',
    is_shared_reference BOOLEAN      NOT NULL DEFAULT TRUE,
    ai_generated        BOOLEAN      NOT NULL DEFAULT FALSE,
    ai_provider         VARCHAR(40)  NOT NULL DEFAULT '',
    ai_tokens_used      INT          NOT NULL DEFAULT 0,
    version             INT          NOT NULL DEFAULT 1,
    parent_doc_id       VARCHAR(64)  NULL,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kurikulum_docs_folder
    ON kurikulum.teaching_documents (academic_year, semester, subject_code, grade_level);

CREATE INDEX IF NOT EXISTS idx_kurikulum_docs_teacher
    ON kurikulum.teaching_documents (teacher_sso_id, academic_year, semester);

CREATE INDEX IF NOT EXISTS idx_kurikulum_docs_shared
    ON kurikulum.teaching_documents (status, subject_code);

CREATE TABLE IF NOT EXISTS kurikulum.document_assignments (
    id                 VARCHAR(64)  PRIMARY KEY,
    title              VARCHAR(255) NOT NULL,
    description        TEXT         NOT NULL DEFAULT '',
    academic_year      VARCHAR(32)  NOT NULL DEFAULT '',
    semester           VARCHAR(16)  NOT NULL DEFAULT '1',
    required_doc_types JSONB        NOT NULL DEFAULT '[]'::jsonb,
    target_scope       VARCHAR(32)  NOT NULL DEFAULT 'ALL_TEACHERS',
    target_teacher_ids JSONB        NOT NULL DEFAULT '[]'::jsonb,
    subject_code       VARCHAR(64)  NOT NULL DEFAULT '',
    grade_level        VARCHAR(16)  NOT NULL DEFAULT '',
    due_date           TIMESTAMPTZ  NOT NULL,
    require_published  BOOLEAN      NOT NULL DEFAULT FALSE,
    is_active          BOOLEAN      NOT NULL DEFAULT TRUE,
    created_by_sso_id  VARCHAR(128) NOT NULL DEFAULT '',
    created_by_name    VARCHAR(255) NOT NULL DEFAULT '',
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kurikulum_assign_period
    ON kurikulum.document_assignments (academic_year, semester, is_active, due_date);

CREATE TABLE IF NOT EXISTS kurikulum.assignment_reminders (
    id                VARCHAR(64)  PRIMARY KEY,
    assignment_id     VARCHAR(64)  NOT NULL REFERENCES kurikulum.document_assignments(id) ON DELETE CASCADE,
    teacher_sso_id    VARCHAR(128) NOT NULL DEFAULT '',
    teacher_name      VARCHAR(255) NOT NULL DEFAULT '',
    teacher_phone     VARCHAR(64)  NOT NULL DEFAULT '',
    missing_doc_types JSONB        NOT NULL DEFAULT '[]'::jsonb,
    message           TEXT         NOT NULL DEFAULT '',
    channel           VARCHAR(32)  NOT NULL DEFAULT 'IN_APP',
    wa_status         VARCHAR(32)  NOT NULL DEFAULT 'SKIPPED',
    wa_error          TEXT         NOT NULL DEFAULT '',
    sent_by_sso_id    VARCHAR(128) NOT NULL DEFAULT '',
    sent_by_name      VARCHAR(255) NOT NULL DEFAULT '',
    sent_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    read_at           TIMESTAMPTZ  NULL
);

CREATE INDEX IF NOT EXISTS idx_kurikulum_reminders_assign
    ON kurikulum.assignment_reminders (assignment_id, sent_at DESC);

CREATE INDEX IF NOT EXISTS idx_kurikulum_reminders_teacher
    ON kurikulum.assignment_reminders (teacher_sso_id, read_at, sent_at DESC);
