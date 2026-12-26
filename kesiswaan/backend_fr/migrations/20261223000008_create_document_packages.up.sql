-- Migrasi reversible: simpan paket 9 dokumen perangkat ajar berversi per sesi guru.
CREATE TABLE IF NOT EXISTS kurikulum.document_packages (
    id            VARCHAR(64)  PRIMARY KEY,
    session_id    VARCHAR(64)  NOT NULL,
    document_id   VARCHAR(64)  NULL,
    version       INT          NOT NULL DEFAULT 1,
    academic_year VARCHAR(32)  NOT NULL,
    semester      VARCHAR(16)  NOT NULL,
    subject_code  VARCHAR(100) NOT NULL,
    subject_name  VARCHAR(200) NOT NULL,
    grade_level   VARCHAR(16)  NOT NULL,
    teacher_id    VARCHAR(128) NOT NULL,
    teacher_name  VARCHAR(255) NOT NULL,
    folder_path   TEXT         NOT NULL,
    status        VARCHAR(32)  NOT NULL DEFAULT 'dibuat',
    files_json    JSONB        NOT NULL DEFAULT '[]'::jsonb,
    snapshot_json JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_kurikulum_doc_packages_session_ver
    ON kurikulum.document_packages (session_id, version);

CREATE INDEX IF NOT EXISTS idx_kurikulum_doc_packages_teacher_period
    ON kurikulum.document_packages (teacher_id, academic_year, semester);
