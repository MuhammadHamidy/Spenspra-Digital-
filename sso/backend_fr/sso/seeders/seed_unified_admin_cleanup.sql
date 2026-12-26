DELETE FROM accounts
WHERE id IN (
    'user-super-admin-1',
    'user-admin-rapor-1',
    'user-admin-perpus-1',
    'user-admin-absensi-1',
    'user-admin-1',
    'local-admin-perpus',
    'local-admin-elearning',
    'local-admin-rapor'
);

DELETE FROM roles
WHERE name IN ('SUPER_ADMIN', 'ADMIN_RAPOR', 'ADMIN_PERPUS', 'ADMIN_ABSENSI', 'ADMIN_PROKTOR')
  AND NOT EXISTS (
      SELECT 1
      FROM accounts
      WHERE accounts.role_id = roles.id
  );
