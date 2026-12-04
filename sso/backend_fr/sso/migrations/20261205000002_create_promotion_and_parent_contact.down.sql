-- 20261205000002_create_promotion_and_parent_contact.down.sql
DROP TABLE IF EXISTS student_class_history;
DROP TABLE IF EXISTS promotion_batches;

ALTER TABLE accounts
    DROP COLUMN IF EXISTS student_status,
    DROP COLUMN IF EXISTS parent_phone;

ALTER TABLE school_people
    DROP COLUMN IF EXISTS graduation_year,
    DROP COLUMN IF EXISTS student_status,
    DROP COLUMN IF EXISTS parent_name,
    DROP COLUMN IF EXISTS parent_phone;
