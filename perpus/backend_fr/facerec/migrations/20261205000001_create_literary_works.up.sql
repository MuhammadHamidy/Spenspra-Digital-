-- ==============================================================================
-- Migration: 20261205000001_create_literary_works.up.sql
-- Database: perpusdig
-- Description: Karya hasil penulisan siswa & guru dengan alur kurasi wajib
--              (DRAFT | PENDING_CURATION | NEED_REVISION | PUBLISHED | REJECTED).
-- ==============================================================================

CREATE TABLE IF NOT EXISTS literary_works (
    id              VARCHAR(64)  PRIMARY KEY,
    author_sso_id   VARCHAR(100) NOT NULL,
    author_name     VARCHAR(200) NOT NULL DEFAULT '',
    author_role     VARCHAR(30)  NOT NULL DEFAULT 'SISWA',
    author_class    VARCHAR(50)  NOT NULL DEFAULT '',
    title           VARCHAR(255) NOT NULL,
    category        VARCHAR(40)  NOT NULL DEFAULT 'CERPEN', -- CERPEN | ESAI | ARTIKEL | RESENSI | KARYA_ILMIAH
    synopsis        TEXT         NOT NULL DEFAULT '',
    file_url        TEXT         NOT NULL DEFAULT '',
    content_text    TEXT         NOT NULL DEFAULT '',
    curation_status VARCHAR(30)  NOT NULL DEFAULT 'PENDING_CURATION', -- DRAFT | PENDING_CURATION | NEED_REVISION | PUBLISHED | REJECTED
    curator_sso_id  VARCHAR(100) NOT NULL DEFAULT '',
    curator_name    VARCHAR(200) NOT NULL DEFAULT '',
    curator_note    TEXT         NOT NULL DEFAULT '',
    curated_at      TIMESTAMPTZ  NULL,
    read_count      INT          NOT NULL DEFAULT 0 CHECK (read_count >= 0),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_literary_works_status_created
    ON literary_works (curation_status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_literary_works_author
    ON literary_works (author_sso_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_literary_works_category_status
    ON literary_works (category, curation_status);
