-- ==============================================================================
-- Migration: 20261208000002_create_presensi_and_qr_tables.up.sql
-- Database: presdig_kesiswaan
-- Description: Pemindahan schema presensi per JP, jadwal mapel, guru piket,
--              jurnal mengajar, rekap WA orang tua, dan sesi presensi QR.
-- ==============================================================================

CREATE SCHEMA IF NOT EXISTS presensi;

CREATE TABLE IF NOT EXISTS presensi.lesson_schedules (
    id             VARCHAR(64)  PRIMARY KEY,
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
    id             VARCHAR(64)  PRIMARY KEY,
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
    id                     VARCHAR(64)  PRIMARY KEY,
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
    id             VARCHAR(64)  PRIMARY KEY,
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

CREATE TABLE IF NOT EXISTS presensi.parent_wa_schedules (
    day_of_week    INT          PRIMARY KEY CHECK (day_of_week BETWEEN 1 AND 6),
    dismissal_time VARCHAR(5)   NOT NULL DEFAULT '14:30',
    is_enabled     BOOLEAN      NOT NULL DEFAULT TRUE,
    updated_by     VARCHAR(100) NOT NULL DEFAULT '',
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

INSERT INTO presensi.parent_wa_schedules (day_of_week, dismissal_time, is_enabled, updated_by)
VALUES
    (1, '14:30', TRUE, 'SYSTEM_SEED'),
    (2, '14:30', TRUE, 'SYSTEM_SEED'),
    (3, '14:30', TRUE, 'SYSTEM_SEED'),
    (4, '14:30', TRUE, 'SYSTEM_SEED'),
    (5, '11:30', TRUE, 'SYSTEM_SEED'),
    (6, '13:00', TRUE, 'SYSTEM_SEED')
ON CONFLICT (day_of_week) DO NOTHING;

CREATE TABLE IF NOT EXISTS presensi.parent_wa_logs (
    id                VARCHAR(64)  PRIMARY KEY,
    student_sso_id    VARCHAR(100) NOT NULL,
    student_nisn      VARCHAR(50)  NOT NULL DEFAULT '',
    student_name      VARCHAR(200) NOT NULL DEFAULT '',
    class_name        VARCHAR(50)  NOT NULL DEFAULT '',
    report_date       VARCHAR(10)  NOT NULL,
    parent_name       VARCHAR(150) NOT NULL DEFAULT '',
    parent_phone      VARCHAR(30)  NOT NULL DEFAULT '',
    summary_payload   JSONB        NOT NULL DEFAULT '{}'::jsonb,
    message_text      TEXT         NOT NULL DEFAULT '',
    has_absence_alert BOOLEAN      NOT NULL DEFAULT FALSE,
    status            VARCHAR(20)  NOT NULL DEFAULT 'QUEUED',
    error_message     TEXT         NOT NULL DEFAULT '',
    provider          VARCHAR(40)  NOT NULL DEFAULT 'FONNTE',
    retry_count       INT          NOT NULL DEFAULT 0,
    sent_at           TIMESTAMPTZ  NULL,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_parent_wa_log_student_date UNIQUE (student_sso_id, report_date)
);

CREATE INDEX IF NOT EXISTS idx_parent_wa_logs_date_status
    ON presensi.parent_wa_logs (report_date, status);

CREATE INDEX IF NOT EXISTS idx_parent_wa_logs_class_date
    ON presensi.parent_wa_logs (class_name, report_date);

-- Sesi QR & Rekap Kehadiran Sekolah (dipisahkan dari Rapor tanpa FK ke tabel Rapor)
CREATE TABLE IF NOT EXISTS presensi.qr_sessions (
    id             VARCHAR(64)  PRIMARY KEY,
    class_id       VARCHAR(100) NOT NULL,
    class_name     VARCHAR(100) NOT NULL DEFAULT '',
    course_id      VARCHAR(100) NOT NULL DEFAULT '',
    course_name    VARCHAR(200) NOT NULL DEFAULT '',
    teacher_id     VARCHAR(100) NOT NULL DEFAULT '',
    teacher_name   VARCHAR(200) NOT NULL DEFAULT '',
    session_number INT          NOT NULL DEFAULT 1,
    topic          VARCHAR(200) NOT NULL DEFAULT '',
    session_date   VARCHAR(20)  NOT NULL,
    start_time     VARCHAR(10)  NOT NULL DEFAULT '',
    end_time       VARCHAR(10)  NOT NULL DEFAULT '',
    status         VARCHAR(20)  NOT NULL DEFAULT 'OPEN',
    session_token  VARCHAR(100) NOT NULL DEFAULT '',
    opened_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    late_cutoff_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    closed_at      TIMESTAMPTZ  NULL,
    total_students INT          NOT NULL DEFAULT 0,
    total_present  INT          NOT NULL DEFAULT 0,
    total_late     INT          NOT NULL DEFAULT 0,
    total_alpha    INT          NOT NULL DEFAULT 0,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_presensi_qr_sessions_status
    ON presensi.qr_sessions (status, opened_at DESC);

CREATE INDEX IF NOT EXISTS idx_presensi_qr_sessions_teacher
    ON presensi.qr_sessions (teacher_id, session_date);

CREATE TABLE IF NOT EXISTS presensi.qr_attendances (
    id             VARCHAR(64)  PRIMARY KEY,
    session_id     VARCHAR(64)  NOT NULL REFERENCES presensi.qr_sessions(id) ON DELETE CASCADE,
    student_id     VARCHAR(100) NOT NULL,
    student_nisn   VARCHAR(50)  NOT NULL DEFAULT '',
    student_name   VARCHAR(200) NOT NULL DEFAULT '',
    class_name     VARCHAR(100) NOT NULL DEFAULT '',
    timestamp      TIMESTAMPTZ  NULL,
    status         VARCHAR(20)  NOT NULL DEFAULT 'PENDING',
    method         VARCHAR(30)  NOT NULL DEFAULT 'QR_CODE',
    is_manual_edit BOOLEAN      NOT NULL DEFAULT FALSE,
    edited_by      VARCHAR(100) NOT NULL DEFAULT '',
    notes          TEXT         NOT NULL DEFAULT '',
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_presensi_qr_att UNIQUE (session_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_presensi_qr_att_session_status
    ON presensi.qr_attendances (session_id, status);
