-- 20261205000001_add_cbt_channel_and_proctor_flags.down.sql
DROP INDEX IF EXISTS idx_cbt_exams_channel_status;

ALTER TABLE cbt_exams
    DROP COLUMN IF EXISTS requires_proctor,
    DROP COLUMN IF EXISTS exam_channel;
