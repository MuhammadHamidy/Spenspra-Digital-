-- ==============================================================================
-- Migration: 20261205000001_create_grade_components.up.sql
-- Description: Konfigurasi bobot komponen nilai fleksibel (total = 100%)
--              dan rincian nilai per komponen (Tugas, Keaktifan, UH, UTS, UAS, TKA, dll).
-- ==============================================================================

CREATE TABLE IF NOT EXISTS grade_component_configs (
    id              VARCHAR(64) PRIMARY KEY,
    academic_year   VARCHAR(20)  NOT NULL,
    semester        VARCHAR(20)  NOT NULL,
    subject_code    VARCHAR(100) NOT NULL,
    subject_name    VARCHAR(200) NOT NULL DEFAULT '',
    class_name      VARCHAR(50)  NOT NULL,
    teacher_sso_id  VARCHAR(100) NOT NULL DEFAULT '',
    source_doc_id   VARCHAR(64),
    component_code  VARCHAR(40)  NOT NULL,
    component_label VARCHAR(120) NOT NULL,
    weight_pct      NUMERIC(5,2) NOT NULL DEFAULT 0,
    source_type     VARCHAR(30)  NOT NULL DEFAULT 'MANUAL',
    display_order   INT          NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_grade_comp_cfg UNIQUE (academic_year, semester, subject_code, class_name, component_code)
);

CREATE INDEX IF NOT EXISTS idx_grade_comp_cfg_scope
    ON grade_component_configs (academic_year, semester, class_name, subject_code);

CREATE TABLE IF NOT EXISTS grade_details (
    id              VARCHAR(64) PRIMARY KEY,
    academic_year   VARCHAR(20)  NOT NULL,
    semester        VARCHAR(20)  NOT NULL,
    subject_code    VARCHAR(100) NOT NULL,
    subject_name    VARCHAR(200) NOT NULL DEFAULT '',
    class_name      VARCHAR(50)  NOT NULL,
    student_id      VARCHAR(100) NOT NULL,
    student_nisn    VARCHAR(50)  NOT NULL DEFAULT '',
    student_name    VARCHAR(200) NOT NULL DEFAULT '',
    component_code  VARCHAR(40)  NOT NULL,
    item_label      VARCHAR(120) NOT NULL DEFAULT 'Nilai Utama',
    score           NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (score >= 0 AND score <= 100),
    source_ref_id   VARCHAR(100) NOT NULL DEFAULT '',
    input_by        VARCHAR(100) NOT NULL DEFAULT '',
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_grade_details_entry UNIQUE (academic_year, semester, subject_code, class_name, student_id, component_code, item_label)
);

CREATE INDEX IF NOT EXISTS idx_grade_details_scope
    ON grade_details (academic_year, semester, subject_code, class_name);

CREATE INDEX IF NOT EXISTS idx_grade_details_student
    ON grade_details (student_id, academic_year, semester);

CREATE INDEX IF NOT EXISTS idx_grade_details_nisn
    ON grade_details (student_nisn);
