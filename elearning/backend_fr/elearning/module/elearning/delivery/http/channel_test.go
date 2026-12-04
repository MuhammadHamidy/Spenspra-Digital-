package http

import (
	"testing"

	"github.com/rapor/rapor-be/rapor/module/elearning/domain"
)

func TestNormalizeExamChannel(t *testing.T) {
	cases := []struct {
		name        string
		channel     string
		category    string
		wantChannel string
		wantCat     string
		wantProctor bool
	}{
		{name: "explicit BELAJAR", channel: "BELAJAR", wantChannel: "BELAJAR", wantCat: "REGULAR", wantProctor: false},
		{name: "legacy REGULAR", category: "REGULAR", wantChannel: "BELAJAR", wantCat: "REGULAR", wantProctor: false},
		{name: "alias UH", channel: "UH", wantChannel: "BELAJAR", wantCat: "REGULAR", wantProctor: false},
		{name: "explicit UTS", channel: "UTS", wantChannel: "UTS", wantCat: "SEMESTER_UTS", wantProctor: false},
		{name: "legacy SEMESTER_UTS", category: "SEMESTER_UTS", wantChannel: "UTS", wantCat: "SEMESTER_UTS", wantProctor: false},
		{name: "alias ASTS", channel: "ASTS", wantChannel: "UTS", wantCat: "SEMESTER_UTS", wantProctor: false},
		{name: "explicit UAS", channel: "UAS", wantChannel: "UAS", wantCat: "SEMESTER_UAS", wantProctor: true},
		{name: "legacy SEMESTER_UAS", category: "SEMESTER_UAS", wantChannel: "UAS", wantCat: "SEMESTER_UAS", wantProctor: true},
		{name: "alias ASAS", channel: "ASAS", wantChannel: "UAS", wantCat: "SEMESTER_UAS", wantProctor: true},
		{name: "explicit TKA", channel: "TKA", wantChannel: "TKA", wantCat: "TKA", wantProctor: true},
		{name: "legacy TKA category", category: "TKA", wantChannel: "TKA", wantCat: "TKA", wantProctor: true},
		{name: "empty fallback", wantChannel: "BELAJAR", wantCat: "REGULAR", wantProctor: false},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			gotCh, gotCat, gotProctor := domain.NormalizeExamChannel(tc.channel, tc.category)
			if gotCh != tc.wantChannel || gotCat != tc.wantCat || gotProctor != tc.wantProctor {
				t.Fatalf("NormalizeExamChannel(%q, %q) = (%q, %q, %v), want (%q, %q, %v)",
					tc.channel, tc.category, gotCh, gotCat, gotProctor, tc.wantChannel, tc.wantCat, tc.wantProctor)
			}
		})
	}
}

func TestProctorRetainsScoreAndMonitoringAccess(t *testing.T) {
	proctorRoles := []string{"PROKTOR", "ADMIN_PROKTOR", "KOORDINATOR_UAS", "GURU_PROKTOR"}
	for _, r := range proctorRoles {
		if !canManageAll(r) {
			t.Fatalf("expected canManageAll(%q) to be true", r)
		}
		if !isTeacherRole(r) {
			t.Fatalf("expected isTeacherRole(%q) to be true", r)
		}
		if !isStaffExamViewer(r) {
			t.Fatalf("expected isStaffExamViewer(%q) to be true so proctor can view scores", r)
		}
	}
}
