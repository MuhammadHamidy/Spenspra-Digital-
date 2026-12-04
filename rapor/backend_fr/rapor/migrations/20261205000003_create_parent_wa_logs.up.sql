-- ==============================================================================
-- Migration: 20261205000003_create_parent_wa_logs.up.sql
-- Description: Penambahan field parent_phone/parent_name pada accounts e-Rapor,
--              jadwal jam pulang sekolah (WIB), dan log pengiriman WA Orang Tua.
-- ==============================================================================

CREATE SCHEMA IF NOT EXISTS presensi;

ALTER TABLE accounts
    ADD COLUMN IF NOT EXISTS parent_phone VARCHAR(30) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS parent_name VARCHAR(150) NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS presensi.parent_wa_schedules (
    day_of_week    INT         PRIMARY KEY CHECK (day_of_week BETWEEN 1 AND 6),
    dismissal_time VARCHAR(5)  NOT NULL DEFAULT '14:30',
    is_enabled     BOOLEAN     NOT NULL DEFAULT TRUE,
    updated_by     VARCHAR(100) NOT NULL DEFAULT '',
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
