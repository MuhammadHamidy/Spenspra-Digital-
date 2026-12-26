-- ==============================================================================
-- Migration: 20261209000004_create_uas_conversion.up.sql
-- Description: Menambahkan pelacakan nilai asli vs nilai terkonversi pada grade_details
--              serta tabel uas_conversion_configs per mapel & kelas pengampu.
-- ==============================================================================

ALTER TABLE grade_details
    ADD COLUMN IF NOT EXISTS raw_score NUMERIC(5,2) NULL;

ALTER TABLE grade_details
    ADD COLUMN IF NOT EXISTS is_converted BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS uas_conversion_configs (
    id              VARCHAR(64)  PRIMARY KEY,
    academic_year   VARCHAR(20)  NOT NULL,
    semester        VARCHAR(20)  NOT NULL,
    subject_code    VARCHAR(100) NOT NULL,
    subject_name    VARCHAR(200) NOT NULL DEFAULT '',
    class_name      VARCHAR(50)  NOT NULL,
    nh_min          NUMERIC(5,2) NOT NULL,
    nh_max          NUMERIC(5,2) NOT NULL,
    nc_min          NUMERIC(5,2) NULL,
    nc_max          NUMERIC(5,2) NULL,
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    updated_by      VARCHAR(100) NOT NULL DEFAULT '',
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_uas_conv_scope UNIQUE (academic_year, semester, subject_code, class_name)
);

CREATE INDEX IF NOT EXISTS idx_uas_conv_scope
    ON uas_conversion_configs (academic_year, semester, class_name, subject_code);
