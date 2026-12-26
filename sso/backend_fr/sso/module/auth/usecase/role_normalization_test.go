package usecase

import "testing"

func TestNormalizedLoginRole(t *testing.T) {
	tests := []struct {
		name       string
		username   string
		role       string
		personType string
		want       string
	}{
		{
			name:     "central account is admin regardless of stored role",
			username: "admin_spenspra",
			role:     "GURU",
			want:     "ADMIN",
		},
		{
			name:       "legacy admin uses underlying person type",
			username:   "guru.lama",
			role:       "SUPER_ADMIN",
			personType: "GURU",
			want:       "GURU",
		},
		{
			name:     "legacy super admin without person record is inactive",
			username: "superadmin.lama",
			role:     "SUPER_ADMIN",
			want:     "AKUN_NONAKTIF",
		},
		{
			name:     "legacy service admin without person record is inactive",
			username: "admin.lama",
			role:     "ADMIN_RAPOR",
			want:     "AKUN_NONAKTIF",
		},
		{
			name:       "legacy admin with known person type keeps that role",
			username:   "kepsek.lama",
			role:       "ADMIN_PERPUS",
			personType: "KEPALA_SEKOLAH",
			want:       "KEPALA_SEKOLAH",
		},
		{
			name:     "legacy proctor admin becomes proctor",
			username: "proktor.lama",
			role:     "ADMIN_PROKTOR",
			want:     "PROKTOR",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := normalizedLoginRole(tt.username, tt.role, tt.personType); got != tt.want {
				t.Fatalf("normalizedLoginRole() = %q, want %q", got, tt.want)
			}
		})
	}
}
