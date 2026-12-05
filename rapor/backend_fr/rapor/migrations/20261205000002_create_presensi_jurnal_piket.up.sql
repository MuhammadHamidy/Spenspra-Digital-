-- ==============================================================================
-- Migration: 20261205000002_create_presensi_jurnal_piket.up.sql
-- Description: Schema presensi per jam pelajaran (JP), jadwal mapel,
--              penjadwalan guru piket harian, jurnal mengajar, & presensi 7 status.
-- ==============================================================================

CREATE SCHEMA IF NOT EXISTS presensi;

CREATE TABLE IF NOT EXISTS presensi.lesson_schedules (
    id             VARCHAR(64) PRIMARY KEY,
    academic_year  VARCHAR(20)  NOT NULL DEFAULT '2026/2027',
    semester       VARCHAR(20)  NOT NULL DEFAULT 'GANJIL',
    day_of_week    INT          NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
    period_number  INT          NOT NULL CHECK (period_number >= 1),
    start_time     VARCHAR(10)  NOT NULL DEFAULT '07:00',
    end_time       VARCHAR(10)  NOT NULL DEFAULT '07:40',
    class_name     VARCHAR(50)  NOT NULL,
    subject_code   VARCHAR(100) NOT NULL,
    subject_name   VARCHAR(200) NOT NULL DEFAULT '',
    teacher_sso_id VARCHAR(100) NOT NULL,
    teacher_name   VARCHAR(200) NOT NULL DEFAULT '',
    room_name      VARCHAR(80)  NOT NULL DEFAULT '',
    is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_presensi_lesson_schedule UNIQUE (academic_year, semester, day_of_week, period_number, class_name)
);

CREATE INDEX IF NOT EXISTS idx_presensi_schedules_lookup
    ON presensi.lesson_schedules (academic_year, semester, day_of_week, class_name);

CREATE INDEX IF NOT EXISTS idx_presensi_schedules_teacher
    ON presensi.lesson_schedules (teacher_sso_id, day_of_week);

CREATE TABLE IF NOT EXISTS presensi.duty_teacher_schedules (
    id             VARCHAR(64) PRIMARY KEY,
    academic_year  VARCHAR(20)  NOT NULL DEFAULT '2026/2027',
    semester       VARCHAR(20)  NOT NULL DEFAULT 'GANJIL',
    day_of_week    INT          NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
    teacher_sso_id VARCHAR(100) NOT NULL,
    teacher_name   VARCHAR(200) NOT NULL DEFAULT '',
    notes          TEXT         NOT NULL DEFAULT '',
    is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_presensi_duty_teacher UNIQUE (academic_year, semester, day_of_week, teacher_sso_id)
);

CREATE TABLE IF NOT EXISTS presensi.lesson_journals (
    id                     VARCHAR(64) PRIMARY KEY,
    schedule_id            VARCHAR(64)  NULL,
    teaching_doc_id        VARCHAR(64)  NULL,
    academic_year          VARCHAR(20)  NOT NULL DEFAULT '2026/2027',
    semester               VARCHAR(20)  NOT NULL DEFAULT 'GANJIL',
    session_date           VARCHAR(10)  NOT NULL,
    day_of_week            INT          NOT NULL DEFAULT 1,
    period_number          INT          NOT NULL DEFAULT 1,
    start_time             VARCHAR(10)  NOT NULL DEFAULT '',
    end_time               VARCHAR(10)  NOT NULL DEFAULT '',
    class_name             VARCHAR(50)  NOT NULL,
    subject_code           VARCHAR(100) NOT NULL,
    subject_name           VARCHAR(200) NOT NULL DEFAULT '',
    scheduled_teacher_id   VARCHAR(100) NOT NULL DEFAULT '',
    scheduled_teacher_name VARCHAR(200) NOT NULL DEFAULT '',
    recorded_by_teacher_id VARCHAR(100) NOT NULL,
    recorded_by_teacher_name VARCHAR(200) NOT NULL DEFAULT '',
    is_substitute          BOOLEAN      NOT NULL DEFAULT FALSE,
    substitute_reason      TEXT         NOT NULL DEFAULT '',
    topic_summary          TEXT         NOT NULL DEFAULT '',
    cp_tp_ref              TEXT         NOT NULL DEFAULT '',
    status                 VARCHAR(20)  NOT NULL DEFAULT 'OPEN',
    created_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_presensi_journals_date_class
    ON presensi.lesson_journals (session_date, class_name);

CREATE INDEX IF NOT EXISTS idx_presensi_journals_teacher_date
    ON presensi.lesson_journals (recorded_by_teacher_id, session_date);

CREATE TABLE IF NOT EXISTS presensi.lesson_attendances (
    id             VARCHAR(64) PRIMARY KEY,
    journal_id     VARCHAR(64)  NOT NULL REFERENCES presensi.lesson_journals(id) ON DELETE CASCADE,
    student_sso_id VARCHAR(100) NOT NULL,
    student_nisn   VARCHAR(50)  NOT NULL DEFAULT '',
    student_name   VARCHAR(200) NOT NULL DEFAULT '',
    status         VARCHAR(20)  NOT NULL DEFAULT 'HADIR',
    reason_note    TEXT         NOT NULL DEFAULT '',
    recorded_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_by     VARCHAR(100) NOT NULL DEFAULT '',
    CONSTRAINT uq_presensi_lesson_att UNIQUE (journal_id, student_sso_id)
);

CREATE INDEX IF NOT EXISTS idx_presensi_att_journal
    ON presensi.lesson_attendances (journal_id);

CREATE INDEX IF NOT EXISTS idx_presensi_att_student
    ON presensi.lesson_attendances (student_sso_id);
