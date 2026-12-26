-- Rollback migrasi: hapus tabel paket dokumen perangkat ajar.
DROP TABLE IF EXISTS kurikulum.document_packages;
