-- Rollback migrasi: hapus kolom opsional JP per tingkat.
ALTER TABLE courses
    DROP COLUMN IF EXISTS jp_per_grade;
