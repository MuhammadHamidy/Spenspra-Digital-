-- Seeder sementara untuk akun Administrator Pusat SSO (Admin_Spenspra).
-- HANYA untuk setup awal / pengembangan lokal.
-- Segera ganti kata sandi setelah berhasil masuk di lingkungan produksi/staging!
--
-- Username           : Admin_Spenspra
-- Password sementara : SpenspraAdmin!2026

INSERT INTO roles (id, name, description)
VALUES ('role-admin', 'ADMIN', 'Administrator sekolah pusat SSO')
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description;

INSERT INTO accounts (
    id, username, password_hash, email, full_name, role_id, nim_nip, phone
) VALUES (
    'user-admin-spenspra',
    'Admin_Spenspra',
    '$2a$10$BqY3fNB/r2GGPG8diqHan.DDOAXwx39sfvTEODh5L6c2W6diD6I3e',
    'admin.spenspra@smpn1prambon.sch.id',
    'Admin Sekolah SMP Negeri 1 Prambon',
    'role-admin',
    'ADMIN-SPENSPRA',
    ''
)
ON CONFLICT (username) DO UPDATE SET
    password_hash = EXCLUDED.password_hash,
    role_id       = 'role-admin',
    full_name     = EXCLUDED.full_name,
    updated_at    = CURRENT_TIMESTAMP;
