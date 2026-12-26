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
