-- 20261205000001_add_cbt_channel_and_proctor_flags.up.sql
ALTER TABLE cbt_exams
    ADD COLUMN IF NOT EXISTS exam_channel VARCHAR(24) NOT NULL DEFAULT 'BELAJAR',
    ADD COLUMN IF NOT EXISTS requires_proctor BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE cbt_exams
SET
    exam_channel = CASE
        WHEN UPPER(COALESCE(exam_category, '')) = 'TKA'
            OR title ~* '\mtka\M'
            OR token ~* '^TKA'
            THEN 'TKA'
        WHEN UPPER(COALESCE(exam_category, '')) = 'SEMESTER_UAS'
            OR (COALESCE(is_coordinator_exam, FALSE) = TRUE AND UPPER(COALESCE(exam_category, '')) NOT IN ('SEMESTER_UTS', 'TKA'))
            OR (COALESCE(target_grade_level, '') <> '' AND UPPER(COALESCE(exam_category, '')) NOT IN ('SEMESTER_UTS', 'TKA'))
            THEN 'UAS'
        WHEN UPPER(COALESCE(exam_category, '')) = 'SEMESTER_UTS'
            THEN 'UTS'
        ELSE 'BELAJAR'
    END,
    requires_proctor = CASE
        WHEN UPPER(COALESCE(exam_category, '')) IN ('TKA', 'SEMESTER_UAS')
            OR title ~* '\mtka\M'
            OR token ~* '^TKA'
            OR (COALESCE(is_coordinator_exam, FALSE) = TRUE AND UPPER(COALESCE(exam_category, '')) <> 'SEMESTER_UTS')
            OR (COALESCE(target_grade_level, '') <> '' AND UPPER(COALESCE(exam_category, '')) <> 'SEMESTER_UTS')
            THEN TRUE
        ELSE FALSE
    END
WHERE COALESCE(exam_channel, '') IN ('', 'BELAJAR');

CREATE INDEX IF NOT EXISTS idx_cbt_exams_channel_status
    ON cbt_exams(exam_channel, status);
