-- ==============================================================================
-- Migration: 20261205000004_create_kurikulum_teaching_documents.up.sql
-- Description: Schema kurikulum untuk perangkat pembelajaran guru (RPP, Modul Ajar,
--              RPE, CP, TP, ATP, PROTA, PROMES), folder per mapel, bobot nilai,
--              serta metadata generasi AI hemat token.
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
