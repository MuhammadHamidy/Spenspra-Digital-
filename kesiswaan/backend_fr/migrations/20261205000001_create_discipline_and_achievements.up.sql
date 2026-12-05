-- ==============================================================================
-- Migration: 20261205000001_create_discipline_and_achievements.up.sql
-- Database: presdig_kesiswaan
-- Description: Katalog jenis & bobot poin pelanggaran (dikelola Guru BK/Tatib),
--              catatan pelanggaran siswa, dan catatan prestasi siswa.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS discipline_categories (
    id                VARCHAR(64)  PRIMARY KEY,
    code              VARCHAR(40)  NOT NULL UNIQUE,
    category_name     VARCHAR(200) NOT NULL,
    level             VARCHAR(20)  NOT NULL DEFAULT 'RINGAN', -- RINGAN | SEDANG | BERAT
    default_points    INT          NOT NULL DEFAULT 5 CHECK (default_points >= 0),
    description       TEXT         NOT NULL DEFAULT '',
    managed_by_sso_id VARCHAR(100) NOT NULL DEFAULT '',
    managed_by_name   VARCHAR(200) NOT NULL DEFAULT '',
    is_active         BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_discipline_cat_level
    ON discipline_categories (level, is_active);

CREATE TABLE IF NOT EXISTS student_violations (
    id                 VARCHAR(64)  PRIMARY KEY,
    academic_year      VARCHAR(20)  NOT NULL DEFAULT '2026/2027',
    semester           VARCHAR(20)  NOT NULL DEFAULT 'GANJIL',
    student_sso_id     VARCHAR(100) NOT NULL,
    student_nisn       VARCHAR(50)  NOT NULL DEFAULT '',
    student_name       VARCHAR(200) NOT NULL,
    class_name         VARCHAR(50)  NOT NULL DEFAULT '',
    category_id        VARCHAR(64)  NOT NULL REFERENCES discipline_categories(id),
    category_code      VARCHAR(40)  NOT NULL DEFAULT '',
    category_name      VARCHAR(200) NOT NULL DEFAULT '',
    level              VARCHAR(20)  NOT NULL DEFAULT 'RINGAN',
    points             INT          NOT NULL DEFAULT 5 CHECK (points >= 0),
    incident_date      VARCHAR(10)  NOT NULL,
    description        TEXT         NOT NULL DEFAULT '',
    action_taken       TEXT         NOT NULL DEFAULT '',
    evidence_url       TEXT         NOT NULL DEFAULT '',
    recorded_by_sso_id VARCHAR(100) NOT NULL DEFAULT '',
    recorded_by_name   VARCHAR(200) NOT NULL DEFAULT '',
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_violations_student
    ON student_violations (student_sso_id, academic_year, semester);

CREATE INDEX IF NOT EXISTS idx_student_violations_nisn
    ON student_violations (student_nisn);

CREATE INDEX IF NOT EXISTS idx_student_violations_class
    ON student_violations (class_name, incident_date DESC);

CREATE TABLE IF NOT EXISTS student_achievements (
    id                 VARCHAR(64)  PRIMARY KEY,
    academic_year      VARCHAR(20)  NOT NULL DEFAULT '2026/2027',
    semester           VARCHAR(20)  NOT NULL DEFAULT 'GANJIL',
    student_sso_id     VARCHAR(100) NOT NULL,
    student_nisn       VARCHAR(50)  NOT NULL DEFAULT '',
    student_name       VARCHAR(200) NOT NULL,
    class_name         VARCHAR(50)  NOT NULL DEFAULT '',
    title              VARCHAR(255) NOT NULL,
    level              VARCHAR(30)  NOT NULL DEFAULT 'SEKOLAH', -- SEKOLAH | KECAMATAN | KABUPATEN | PROVINSI | NASIONAL
    rank_or_predicate  VARCHAR(120) NOT NULL DEFAULT '',
    achieved_date      VARCHAR(10)  NOT NULL,
    organizer          VARCHAR(200) NOT NULL DEFAULT '',
    certificate_url    TEXT         NOT NULL DEFAULT '',
    notes              TEXT         NOT NULL DEFAULT '',
    verified_by_sso_id VARCHAR(100) NOT NULL DEFAULT '',
    verified_by_name   VARCHAR(200) NOT NULL DEFAULT '',
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_achievements_student
    ON student_achievements (student_sso_id, achieved_date DESC);

CREATE INDEX IF NOT EXISTS idx_student_achievements_nisn
    ON student_achievements (student_nisn);
