INSERT INTO roles (id, name, description) VALUES
    ('role-guru', 'GURU', 'Guru pengampu kelas'),
    ('role-siswa', 'SISWA', 'Siswa peserta didik'),
    ('role-kepala-sekolah', 'KEPALA_SEKOLAH', 'Kepala sekolah'),
    ('role-tendik', 'TENAGA_KEPENDIDIKAN', 'Tenaga kependidikan'),
    ('role-proktor', 'PROKTOR', 'Pengelola ujian'),
    ('role-nonaktif', 'AKUN_NONAKTIF', 'Akun lama tanpa data personel yang terverifikasi')
ON CONFLICT (id) DO UPDATE SET
    description = EXCLUDED.description;

UPDATE accounts AS account
SET role_id = CASE
    WHEN LOWER(TRIM(account.username)) = LOWER('Admin_Spenspra')
        THEN (SELECT id FROM roles WHERE name = 'ADMIN')
    WHEN legacy_role.name = 'ADMIN_PROKTOR'
        THEN (SELECT id FROM roles WHERE name = 'PROKTOR')
    ELSE COALESCE(
        (
            SELECT CASE person.person_type
                WHEN 'GURU' THEN (SELECT id FROM roles WHERE name = 'GURU')
                WHEN 'SISWA' THEN (SELECT id FROM roles WHERE name = 'SISWA')
                WHEN 'KEPALA_SEKOLAH' THEN (SELECT id FROM roles WHERE name = 'KEPALA_SEKOLAH')
                WHEN 'TENAGA_KEPENDIDIKAN' THEN (SELECT id FROM roles WHERE name = 'TENAGA_KEPENDIDIKAN')
            END
            FROM school_people AS person
            WHERE (
                    NULLIF(account.person_id, '') IS NOT NULL
                    AND account.person_id <> account.id
                    AND person.id = account.person_id
                )
               OR (person.nip IS NOT NULL AND person.nip = account.nim_nip)
               OR (person.nisn IS NOT NULL AND person.nisn = account.nim_nip)
            ORDER BY CASE
                WHEN person.id = account.person_id THEN 0
                ELSE 1
            END
            LIMIT 1
        ),
        (SELECT id FROM roles WHERE name = 'AKUN_NONAKTIF')
    )
END
FROM roles AS legacy_role
WHERE account.role_id = legacy_role.id
  AND legacy_role.name IN (
      'ADMIN',
      'SUPER_ADMIN',
      'ADMIN_RAPOR',
      'ADMIN_PERPUS',
      'ADMIN_ABSENSI',
      'ADMIN_PROKTOR'
  );

DELETE FROM roles
WHERE name IN ('SUPER_ADMIN', 'ADMIN_RAPOR', 'ADMIN_PERPUS', 'ADMIN_ABSENSI', 'ADMIN_PROKTOR');
