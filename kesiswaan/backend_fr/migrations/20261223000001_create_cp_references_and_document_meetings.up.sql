-- ==============================================================================
-- Migration: 20261223000001_create_cp_references_and_document_meetings.up.sql
-- Database: presdig_kesiswaan
-- Description: Menambahkan tabel referensi CP resmi & tabel pertemuan
--              terstruktur per sesi/rancangan perangkat ajar (reversible).
--              Tidak mengubah atau menghapus data perangkat ajar lama.
-- ==============================================================================

CREATE SCHEMA IF NOT EXISTS kurikulum;

CREATE TABLE IF NOT EXISTS kurikulum.cp_references (
    id           VARCHAR(64)  PRIMARY KEY,
    subject_code VARCHAR(100) NOT NULL,
    subject_name VARCHAR(200) NOT NULL,
    fase         VARCHAR(20)  NOT NULL DEFAULT 'D',
    elemen       VARCHAR(200) NOT NULL DEFAULT '',
    cp_text      TEXT         NOT NULL,
    source_ref   VARCHAR(255) NOT NULL DEFAULT '',
    is_active    BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kurikulum_cp_ref_subject
    ON kurikulum.cp_references (UPPER(subject_code), UPPER(subject_name), fase, is_active);

-- Seed CP Bahasa Indonesia Fase D (sumber: template_dokumen/02. Analisis Keterkaitan CP dan TP-1.docx)
INSERT INTO kurikulum.cp_references (id, subject_code, subject_name, fase, elemen, cp_text, source_ref, is_active)
VALUES
    ('cp-bind-d-1', 'BIND', 'Bahasa Indonesia', 'D', 'Menyimak',
     'Menganalisis gagasan, pandangan, arahan, dan/atau pesan dari teks nonsastra berbentuk teks aural (teks yang dibacakan dan/atau didengarkan); dan menganalisis unsur intrinsik teks sastra berbentuk teks aural.',
     'Analisis Keterkaitan CP & TP SMPN 1 Prambon (Bahasa Indonesia Fase D)', TRUE),
    ('cp-bind-d-2', 'BIND', 'Bahasa Indonesia', 'D', 'Membaca dan Memirsa',
     'Menganalisis informasi berupa gagasan, pandangan, arahan, dan/atau pesan dari berbagai tipe teks berwujud teks visual dan/atau audiovisual untuk menemukan makna yang tersurat dan tersirat; menginterpretasi informasi untuk mengungkapkan kepedulian dan/atau pendapat pro/kontra dari berbagai tipe teks berwujud teks visual dan/atau audiovisual; serta mengevaluasi kualitas dan/atau kredibilitas dari berbagai tipe teks berwujud teks visual dan/atau audiovisual menggunakan sumber informasi lain.',
     'Analisis Keterkaitan CP & TP SMPN 1 Prambon (Bahasa Indonesia Fase D)', TRUE),
    ('cp-bind-d-3', 'BIND', 'Bahasa Indonesia', 'D', 'Berbicara, Berdiskusi, dan Mempresentasikan',
     'Mempresentasikan gagasan, pandangan, arahan, dan/atau pesan untuk tujuan pengajuan usul, dan pemberian solusi dalam bentuk monolog, dialog logis, dan/atau berbagai tipe teks secara kritis dan kreatif; dan menyajikan ungkapan kepedulian dari berbagai tipe teks dan/atau teks multimodal.',
     'Analisis Keterkaitan CP & TP SMPN 1 Prambon (Bahasa Indonesia Fase D)', TRUE),
    ('cp-bind-d-4', 'BIND', 'Bahasa Indonesia', 'D', 'Menulis',
     'Menulis gagasan, pandangan, arahan, pesan, pengalaman, dan/atau imajinasi dalam berbagai tipe teks secara logis, kritis, kreatif, menarik, dan/atau indah; menulis ungkapan kepedulian dan/atau pendapat pro/kontra dalam berbagai tipe teks berbentuk teks multimodal; dan menggunakan kosakata baru yang memiliki makna denotatif, konotatif, dan kiasan untuk menulis.',
     'Analisis Keterkaitan CP & TP SMPN 1 Prambon (Bahasa Indonesia Fase D)', TRUE)
ON CONFLICT (id) DO NOTHING;

-- Seed CP Informatika Fase D (sumber: Kepka BSKAP 046/H/KR/2025)
INSERT INTO kurikulum.cp_references (id, subject_code, subject_name, fase, elemen, cp_text, source_ref, is_active)
VALUES
    ('cp-inf-d-1', 'INF', 'Informatika', 'D', 'Berpikir Komputasional',
     'Menerapkan berpikir komputasional untuk memecahkan persoalan komputasi yang mengandung struktur data lebih kompleks dan menganalisis pola untuk menyusun solusi yang efisien.',
     'Kepka BSKAP 046/H/KR/2025 (Informatika Fase D)', TRUE),
    ('cp-inf-d-2', 'INF', 'Informatika', 'D', 'Literasi Digital dan Etika Digital',
     'Memahami cara kerja dan pemanfaatan teknologi digital secara aman, menganalisis risiko keamanan informasi dan perlindungan data pribadi, serta menerapkan etika digital dalam kehidupan sehari-hari.',
     'Kepka BSKAP 046/H/KR/2025 (Informatika Fase D)', TRUE),
    ('cp-inf-d-3', 'INF', 'Informatika', 'D', 'Analisis Data',
     'Mengakses, mengolah, mengelola, dan menganalisis data secara efisien, terstruktur, dan sistematis untuk menginterpretasi informasi dan mengambil keputusan.',
     'Kepka BSKAP 046/H/KR/2025 (Informatika Fase D)', TRUE),
    ('cp-inf-d-4', 'INF', 'Informatika', 'D', 'Algoritma dan Pemrograman',
     'Merancang dan mengembangkan program sederhana menggunakan logika pemrograman terstruktur serta menguji kebenarannya.',
     'Kepka BSKAP 046/H/KR/2025 (Informatika Fase D)', TRUE)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS kurikulum.document_meetings (
    id             VARCHAR(64) PRIMARY KEY,
    session_id     VARCHAR(64) NULL,
    document_id    VARCHAR(64) NULL,
    meeting_number INT         NOT NULL,
    jp             INT         NOT NULL DEFAULT 2,
    focus          TEXT        NOT NULL DEFAULT '',
    objective      TEXT        NOT NULL DEFAULT '',
    material       TEXT        NOT NULL DEFAULT '',
    activities     TEXT        NOT NULL DEFAULT '',
    assessment     TEXT        NOT NULL DEFAULT '',
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kurikulum_meetings_session
    ON kurikulum.document_meetings (session_id, meeting_number);

CREATE INDEX IF NOT EXISTS idx_kurikulum_meetings_document
    ON kurikulum.document_meetings (document_id, meeting_number);
