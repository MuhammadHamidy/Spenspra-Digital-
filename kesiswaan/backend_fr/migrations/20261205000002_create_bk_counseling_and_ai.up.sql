-- ==============================================================================
-- Migration: 20261205000002_create_bk_counseling_and_ai.up.sql
-- Database: presdig_kesiswaan
-- Description: Plotting Guru BK per Rombel, Chatbot AI BK + Crisis Filter,
--              Appointment Konseling Tatap Muka, dan Catatan Sesi Konseling
--              dengan pemisahan privasi (Private Counselor Notes vs Resume).
-- ==============================================================================

CREATE TABLE IF NOT EXISTS bk_counselor_plots (
    id                 VARCHAR(64)  PRIMARY KEY,
    academic_year      VARCHAR(20)  NOT NULL DEFAULT '2026/2027',
    semester           VARCHAR(20)  NOT NULL DEFAULT 'GANJIL',
    class_name         VARCHAR(50)  NOT NULL,
    counselor_sso_id   VARCHAR(100) NOT NULL,
    counselor_name     VARCHAR(200) NOT NULL,
    counselor_nip      VARCHAR(50)  NOT NULL DEFAULT '',
    notes              TEXT         NOT NULL DEFAULT '',
    is_active          BOOLEAN      NOT NULL DEFAULT TRUE,
    assigned_by_sso_id VARCHAR(100) NOT NULL DEFAULT '',
    assigned_by_name   VARCHAR(200) NOT NULL DEFAULT '',
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_bk_plot_period_class UNIQUE (academic_year, semester, class_name)
);

CREATE INDEX IF NOT EXISTS idx_bk_plots_counselor
    ON bk_counselor_plots (counselor_sso_id, is_active);

CREATE TABLE IF NOT EXISTS bk_ai_sessions (
    id              VARCHAR(64)  PRIMARY KEY,
    academic_year   VARCHAR(20)  NOT NULL DEFAULT '2026/2027',
    semester        VARCHAR(20)  NOT NULL DEFAULT 'GANJIL',
    student_sso_id  VARCHAR(100) NOT NULL,
    student_nisn    VARCHAR(50)  NOT NULL DEFAULT '',
    student_name    VARCHAR(200) NOT NULL,
    class_name      VARCHAR(50)  NOT NULL DEFAULT '',
    title           VARCHAR(200) NOT NULL DEFAULT 'Sesi Konsultasi AI BK',
    status          VARCHAR(30)  NOT NULL DEFAULT 'ACTIVE',
    crisis_flag     BOOLEAN      NOT NULL DEFAULT FALSE,
    crisis_keyword  VARCHAR(100) NOT NULL DEFAULT '',
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bk_ai_sessions_student
    ON bk_ai_sessions (student_sso_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS bk_ai_messages (
    id                  VARCHAR(64) PRIMARY KEY,
    session_id          VARCHAR(64) NOT NULL REFERENCES bk_ai_sessions(id) ON DELETE CASCADE,
    role                VARCHAR(20) NOT NULL, -- USER | ASSISTANT | SYSTEM_CRISIS
    content             TEXT        NOT NULL,
    model_used          VARCHAR(80) NOT NULL DEFAULT '',
    is_crisis_triggered BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bk_ai_messages_session
    ON bk_ai_messages (session_id, created_at ASC);

CREATE TABLE IF NOT EXISTS bk_appointments (
    id               VARCHAR(64)  PRIMARY KEY,
    academic_year    VARCHAR(20)  NOT NULL DEFAULT '2026/2027',
    semester         VARCHAR(20)  NOT NULL DEFAULT 'GANJIL',
    student_sso_id   VARCHAR(100) NOT NULL,
    student_nisn     VARCHAR(50)  NOT NULL DEFAULT '',
    student_name     VARCHAR(200) NOT NULL,
    class_name       VARCHAR(50)  NOT NULL DEFAULT '',
    counselor_sso_id VARCHAR(100) NOT NULL DEFAULT '',
    counselor_name   VARCHAR(200) NOT NULL DEFAULT '',
    ai_session_id    VARCHAR(64)  NOT NULL DEFAULT '',
    topic            VARCHAR(250) NOT NULL,
    description      TEXT         NOT NULL DEFAULT '',
    preferred_date   VARCHAR(20)  NOT NULL,
    preferred_time   VARCHAR(20)  NOT NULL DEFAULT '',
    scheduled_date   VARCHAR(20)  NOT NULL DEFAULT '',
    scheduled_time   VARCHAR(20)  NOT NULL DEFAULT '',
    location         VARCHAR(120) NOT NULL DEFAULT 'Ruang BK SMPN 1 Prambon',
    status           VARCHAR(30)  NOT NULL DEFAULT 'PENDING', -- PENDING | CONFIRMED | COMPLETED | CANCELLED | RESCHEDULED
    urgency          VARCHAR(20)  NOT NULL DEFAULT 'NORMAL',  -- NORMAL | URGENT | CRISIS
    counselor_reply  TEXT         NOT NULL DEFAULT '',
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bk_appointments_student
    ON bk_appointments (student_sso_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bk_appointments_counselor
    ON bk_appointments (counselor_sso_id, status, preferred_date);

CREATE TABLE IF NOT EXISTS bk_session_records (
    id                      VARCHAR(64)  PRIMARY KEY,
    appointment_id          VARCHAR(64)  NOT NULL DEFAULT '',
    academic_year           VARCHAR(20)  NOT NULL DEFAULT '2026/2027',
    semester                VARCHAR(20)  NOT NULL DEFAULT 'GANJIL',
    student_sso_id          VARCHAR(100) NOT NULL,
    student_nisn            VARCHAR(50)  NOT NULL DEFAULT '',
    student_name            VARCHAR(200) NOT NULL,
    class_name              VARCHAR(50)  NOT NULL DEFAULT '',
    counselor_sso_id        VARCHAR(100) NOT NULL,
    counselor_name          VARCHAR(200) NOT NULL,
    session_date            VARCHAR(20)  NOT NULL,
    category                VARCHAR(60)  NOT NULL DEFAULT 'PRIBADI', -- PRIBADI | SOSIAL | BELAJAR | KARIR
    private_counselor_notes TEXT         NOT NULL DEFAULT '',
    student_resume          TEXT         NOT NULL DEFAULT '',
    student_feedback        TEXT         NOT NULL DEFAULT '',
    follow_up_plan          TEXT         NOT NULL DEFAULT '',
    created_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bk_records_student
    ON bk_session_records (student_sso_id, session_date DESC);

CREATE INDEX IF NOT EXISTS idx_bk_records_counselor
    ON bk_session_records (counselor_sso_id, session_date DESC);
