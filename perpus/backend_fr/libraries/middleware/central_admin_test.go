package middleware

import "testing"

func TestNormalizeSSORoleRestrictsCentralAdmin(t *testing.T) {
	tests := []struct {
		username string
		role     string
		want     string
	}{
		{username: "admin_spenspra", role: "SUPER_ADMIN", want: "ADMIN"},
		{username: "guru.lama", role: "SUPER_ADMIN", want: "GURU"},
		{username: "pustakawan", role: "ADMIN_PERPUS", want: "PUSTAKAWAN"},
		{username: "proktor", role: "ADMIN_PROKTOR", want: "PROKTOR"},
	}

	for _, tt := range tests {
		if got := normalizeSSORole(tt.username, tt.role); got != tt.want {
			t.Errorf("normalizeSSORole(%q, %q) = %q, want %q", tt.username, tt.role, got, tt.want)
		}
	}
}

func TestNormalizeSSORoleWithPositionsGrantsPustakawan(t *testing.T) {
	tests := []struct {
		name      string
		username  string
		role      string
		positions []string
		want      string
	}{
		{name: "guru pustakawan", username: "guru.budi", role: "GURU", positions: []string{"PUSTAKAWAN"}, want: "PUSTAKAWAN"},
		{name: "tendik kepala perpustakaan", username: "tendik.siti", role: "TENAGA_KEPENDIDIKAN", positions: []string{"KEPALA_PERPUSTAKAAN"}, want: "PUSTAKAWAN"},
		{name: "siswa never escalated", username: "siswa.ani", role: "SISWA", positions: []string{"PUSTAKAWAN"}, want: "SISWA"},
		{name: "central admin stays admin", username: "Admin_Spenspra", role: "ADMIN", positions: []string{"PUSTAKAWAN"}, want: "ADMIN"},
		{name: "guru wali kelas stays guru", username: "guru.adi", role: "GURU", positions: []string{"WALI_KELAS"}, want: "GURU"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := normalizeSSORoleWithPositions(tt.username, tt.role, tt.positions); got != tt.want {
				t.Errorf("normalizeSSORoleWithPositions(%q, %q, %v) = %q, want %q", tt.username, tt.role, tt.positions, got, tt.want)
			}
		})
	}
}
