-- Migrasi reversible: tambah kolom opsional JP per tingkat (VII/VIII/IX) pada master mata pelajaran.
ALTER TABLE courses
    ADD COLUMN IF NOT EXISTS jp_per_grade JSONB NOT NULL DEFAULT '{}'::jsonb;
