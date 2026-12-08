package qrsession

import (
	"testing"
	"time"
)

func TestEvaluateScanStatus_OnTimeAndLate(t *testing.T) {
	now := time.Now()
	cutoffFuture := now.Add(10 * time.Minute)
	st, isLate := evaluateScanStatus(now, &cutoffFuture)
	if st != StatusHadir || isLate {
		t.Fatalf("expected HADIR before cutoff, got status=%s isLate=%v", st, isLate)
	}

	cutoffPast := now.Add(-1 * time.Minute)
	st, isLate = evaluateScanStatus(now, &cutoffPast)
	if st != StatusTerlambat || !isLate {
		t.Fatalf("expected TERLAMBAT after cutoff, got status=%s isLate=%v", st, isLate)
	}
}

func TestSummarizeAttendances(t *testing.T) {
	items := []*QRAttendance{
		{StudentID: "1", Status: StatusHadir},
		{StudentID: "2", Status: StatusTerlambat},
		{StudentID: "3", Status: StatusSakit},
		{StudentID: "4", Status: StatusIzin},
		{StudentID: "5", Status: StatusAlpha},
		{StudentID: "6", Status: StatusPending},
	}
	sum := summarizeAttendances(items)
	if sum.TotalStudents != 6 || sum.TotalHadir != 1 || sum.TotalLate != 1 ||
		sum.TotalSakit != 1 || sum.TotalIzin != 1 || sum.TotalAlpha != 1 || sum.TotalPending != 1 {
		t.Fatalf("unexpected summary: %+v", sum)
	}
}
