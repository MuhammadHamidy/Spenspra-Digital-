DROP INDEX IF EXISTS presensi.idx_presensi_journals_delivery;

ALTER TABLE presensi.lesson_journals
    DROP COLUMN IF EXISTS delivery_status;

ALTER TABLE presensi.lesson_journals
    DROP COLUMN IF EXISTS meeting_number;

ALTER TABLE presensi.lesson_journals
    DROP COLUMN IF EXISTS meeting_id;
