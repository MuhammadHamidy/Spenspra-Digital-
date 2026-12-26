-- Rollback migrasi 20261223000005: hapus baris CP baru yang ditambahkan migrasi ini.
-- Baris awal cp-bind-d-1..4 dan cp-inf-d-1..4 tetap dipertahankan.
DELETE FROM kurikulum.cp_references
WHERE id IN (
    'cp-pai-d-1', 'cp-pai-d-2', 'cp-pai-d-3', 'cp-pai-d-4', 'cp-pai-d-5',
    'cp-pp-d-1', 'cp-pp-d-2', 'cp-pp-d-3', 'cp-pp-d-4',
    'cp-mat-d-1', 'cp-mat-d-2', 'cp-mat-d-3', 'cp-mat-d-4', 'cp-mat-d-5',
    'cp-ipa-d-1', 'cp-ipa-d-2',
    'cp-ips-d-1', 'cp-ips-d-2',
    'cp-big-d-1', 'cp-big-d-2', 'cp-big-d-3',
    'cp-pjok-d-1', 'cp-pjok-d-2', 'cp-pjok-d-3', 'cp-pjok-d-4',
    'cp-sbp-d-1', 'cp-sbp-d-2', 'cp-sbp-d-3', 'cp-sbp-d-4', 'cp-sbp-d-5',
    'cp-sbp-d-6', 'cp-sbp-d-7', 'cp-sbp-d-8', 'cp-sbp-d-9'
);
