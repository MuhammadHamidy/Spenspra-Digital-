CREATE TABLE IF NOT EXISTS kurikulum.document_versions (
    id VARCHAR(80) PRIMARY KEY,
    document_id VARCHAR(80) NOT NULL,
    session_id VARCHAR(80),
    version INTEGER NOT NULL DEFAULT 1,
    folder_path TEXT NOT NULL DEFAULT '',
    docx_path TEXT NOT NULL DEFAULT '',
    pdf_path TEXT NOT NULL DEFAULT '',
    docx_size_bytes BIGINT NOT NULL DEFAULT 0,
    pdf_size_bytes BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_kurikulum_doc_versions_doc_ver
    ON kurikulum.document_versions (document_id, version);

CREATE INDEX IF NOT EXISTS idx_kurikulum_doc_versions_lookup
    ON kurikulum.document_versions (document_id, version DESC);
