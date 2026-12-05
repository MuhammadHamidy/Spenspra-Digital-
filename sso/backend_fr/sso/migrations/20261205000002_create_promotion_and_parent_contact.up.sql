-- 20261205000002_create_promotion_and_parent_contact.up.sql
ALTER TABLE school_people
    ADD COLUMN IF NOT EXISTS parent_phone VARCHAR(30) DEFAULT '',
    ADD COLUMN IF NOT EXISTS parent_name VARCHAR(150) DEFAULT '',
    ADD COLUMN IF NOT EXISTS student_status VARCHAR(20) DEFAULT 'ACTIVE',
    ADD COLUMN IF NOT EXISTS graduation_year INT NULL;

UPDATE school_people
SET parent_phone = phone
WHERE person_type = 'SISWA'
  AND COALESCE(parent_phone, '') = ''
  AND COALESCE(phone, '') <> '';

ALTER TABLE accounts
    ADD COLUMN IF NOT EXISTS parent_phone VARCHAR(30) DEFAULT '',
    ADD COLUMN IF NOT EXISTS student_status VARCHAR(20) DEFAULT 'ACTIVE';

CREATE TABLE IF NOT EXISTS promotion_batches (
    id VARCHAR(36) PRIMARY KEY,
    from_academic_year VARCHAR(30) NOT NULL,
    to_academic_year VARCHAR(30) NOT NULL,
    executed_by_sso_id VARCHAR(64) NOT NULL,
    executed_by_name VARCHAR(150) DEFAULT '',
    total_promoted INT NOT NULL DEFAULT 0,
    total_retained INT NOT NULL DEFAULT 0,
    total_graduated INT NOT NULL DEFAULT 0,
    total_mutated INT NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'APPLIED',
    notes TEXT DEFAULT '',
    rolled_back_at TIMESTAMP WITH TIME ZONE NULL,
    rolled_back_by VARCHAR(64) DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS student_class_history (
    id VARCHAR(36) PRIMARY KEY,
    batch_id VARCHAR(36) NULL REFERENCES promotion_batches(id) ON DELETE SET NULL,
    student_sso_id VARCHAR(36) NOT NULL,
    student_nisn VARCHAR(50) DEFAULT '',
    student_name VARCHAR(150) DEFAULT '',
    academic_year VARCHAR(30) NOT NULL,
    from_class_name VARCHAR(100) DEFAULT '',
    to_class_name VARCHAR(100) DEFAULT '',
    from_student_status VARCHAR(20) DEFAULT 'ACTIVE',
    to_student_status VARCHAR(20) DEFAULT 'ACTIVE',
    action VARCHAR(24) NOT NULL,
    effective_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_school_people_student_status ON school_people(student_status);
CREATE INDEX IF NOT EXISTS idx_student_class_history_batch ON student_class_history(batch_id);
CREATE INDEX IF NOT EXISTS idx_student_class_history_student ON student_class_history(student_sso_id);
CREATE INDEX IF NOT EXISTS idx_promotion_batches_status_created ON promotion_batches(status, created_at DESC);
