ALTER TABLE presensi.lesson_journals
    ADD COLUMN IF NOT EXISTS meeting_id VARCHAR(80);

ALTER TABLE presensi.lesson_journals
    ADD COLUMN IF NOT EXISTS meeting_number INTEGER NOT NULL DEFAULT 0;

ALTER TABLE presensi.lesson_journals
    ADD COLUMN IF NOT EXISTS delivery_status VARCHAR(24) NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_presensi_journals_delivery
    ON presensi.lesson_journals (class_name, subject_code, meeting_id, session_date DESC, period_number DESC);
