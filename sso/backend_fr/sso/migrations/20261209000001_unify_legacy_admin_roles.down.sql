INSERT INTO roles (id, name, description) VALUES
    ('role-super-admin', 'SUPER_ADMIN', 'Role admin lama (dipulihkan saat rollback)'),
    ('role-admin-rapor', 'ADMIN_RAPOR', 'Role admin e-Rapor lama (dipulihkan saat rollback)'),
    ('role-admin-perpus', 'ADMIN_PERPUS', 'Role admin perpustakaan lama (dipulihkan saat rollback)'),
    ('role-admin-absensi', 'ADMIN_ABSENSI', 'Role admin presensi lama (dipulihkan saat rollback)'),
    ('role-admin-proktor', 'ADMIN_PROKTOR', 'Role admin proktor lama (dipulihkan saat rollback)')
ON CONFLICT (id) DO NOTHING;
