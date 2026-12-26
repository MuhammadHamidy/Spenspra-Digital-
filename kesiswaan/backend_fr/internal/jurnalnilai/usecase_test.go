package jurnalnilai_test

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/jurnalnilai"
)

type mockRepo struct {
	cols    map[string]*jurnalnilai.DailyGradeColumn
	entries map[string]*jurnalnilai.DailyGradeEntry
}

func newMockRepo() *mockRepo {
	return &mockRepo{
		cols:    make(map[string]*jurnalnilai.DailyGradeColumn),
		entries: make(map[string]*jurnalnilai.DailyGradeEntry),
	}
}

func (m *mockRepo) ListColumns(_ context.Context, filter jurnalnilai.GridFilter) ([]jurnalnilai.DailyGradeColumn, error) {
	out := make([]jurnalnilai.DailyGradeColumn, 0)
	for _, c := range m.cols {
		if filter.ClassName != "" && !strings.EqualFold(c.ClassName, filter.ClassName) {
			continue
		}
		if filter.SubjectCode != "" && !strings.EqualFold(c.SubjectCode, filter.SubjectCode) {
			continue
		}
		out = append(out, *c)
	}
	return out, nil
}

func (m *mockRepo) GetColumnByID(_ context.Context, id string) (*jurnalnilai.DailyGradeColumn, error) {
	c, ok := m.cols[id]
	if !ok {
		return nil, nil
	}
	cp := *c
	return &cp, nil
}

func (m *mockRepo) CreateColumn(_ context.Context, col *jurnalnilai.DailyGradeColumn) error {
	cp := *col
	m.cols[col.ID] = &cp
	return nil
}

func (m *mockRepo) UpdateColumn(_ context.Context, col *jurnalnilai.DailyGradeColumn) error {
	cp := *col
	m.cols[col.ID] = &cp
	return nil
}

func (m *mockRepo) DeleteColumnWithEntries(_ context.Context, id string) error {
	delete(m.cols, id)
	for k, e := range m.entries {
		if e.ColumnID == id {
			delete(m.entries, k)
		}
	}
	return nil
}

func (m *mockRepo) ListEntriesByColumnIDs(_ context.Context, colIDs []string) ([]jurnalnilai.DailyGradeEntry, error) {
	set := make(map[string]bool, len(colIDs))
	for _, id := range colIDs {
		set[id] = true
	}
	out := make([]jurnalnilai.DailyGradeEntry, 0)
	for _, e := range m.entries {
		if set[e.ColumnID] {
			out = append(out, *e)
		}
	}
	return out, nil
}

func (m *mockRepo) UpsertEntries(_ context.Context, entries []*jurnalnilai.DailyGradeEntry) error {
	for _, e := range entries {
		key := e.ColumnID + "|" + e.StudentSsoID
		if e.Score == nil && strings.TrimSpace(e.Note) == "" {
			delete(m.entries, key)
			continue
		}
		cp := *e
		m.entries[key] = &cp
	}
	return nil
}

func (m *mockRepo) ListStudentItems(_ context.Context, studentSsoID, nisn, _, _ string) ([]jurnalnilai.StudentDailyGradeItem, error) {
	out := make([]jurnalnilai.StudentDailyGradeItem, 0)
	if strings.TrimSpace(studentSsoID) == "" && strings.TrimSpace(nisn) == "" {
		return out, nil
	}
	for _, e := range m.entries {
		if e.Score == nil {
			continue
		}
		matchID := studentSsoID != "" && e.StudentSsoID == studentSsoID
		matchNISN := nisn != "" && e.StudentNISN == nisn
		if !matchID && !matchNISN {
			continue
		}
		col := m.cols[e.ColumnID]
		if col == nil {
			continue
		}
		out = append(out, jurnalnilai.StudentDailyGradeItem{
			EntryID:        e.ID,
			ColumnID:       col.ID,
			ClassName:      col.ClassName,
			SubjectCode:    col.SubjectCode,
			SubjectName:    col.SubjectName,
			Title:          col.Title,
			Category:       col.Category,
			AssessmentDate: col.AssessmentDate,
			Score:          e.Score,
			MaxScore:       col.MaxScore,
			Note:           e.Note,
			TeacherName:    e.RecordedByName,
		})
	}
	return out, nil
}

func TestColumnsBulkScoresAndStudentIsolation(t *testing.T) {
	ctx := context.Background()
	uc := jurnalnilai.NewUseCase(newMockRepo())

	// Validation
	if _, err := uc.CreateColumn(ctx, "g1", "Pak Hamid", "GURU", jurnalnilai.SaveColumnRequest{}); err == nil {
		t.Fatal("expected validation error for empty column")
	}

	c1, err := uc.CreateColumn(ctx, "g1", "Pak Hamid", "GURU", jurnalnilai.SaveColumnRequest{
		ClassName:   "VII-A",
		SubjectCode: "BI",
		SubjectName: "Bahasa Indonesia",
		Title:       "Tugas 1",
		Category:    "TUGAS",
	})
	if err != nil {
		t.Fatalf("create col1 error: %v", err)
	}
	c2, err := uc.CreateColumn(ctx, "g1", "Pak Hamid", "GURU", jurnalnilai.SaveColumnRequest{
		ClassName:   "VII-A",
		SubjectCode: "BI",
		SubjectName: "Bahasa Indonesia",
		Title:       "Praktik Membaca",
		Category:    "PRAKTIK",
	})
	if err != nil {
		t.Fatalf("create col2 error: %v", err)
	}

	// Ownership guard
	if err := uc.DeleteColumn(ctx, "g2", "GURU", c1.ID); err == nil {
		t.Fatal("expected forbidden error when another teacher deletes column")
	}

	s80, s90, s70 := 80.0, 90.0, 70.0
	grid, err := uc.BulkSaveScores(ctx, "g1", "Pak Hamid", jurnalnilai.BulkSaveScoresRequest{
		ClassName:   "VII-A",
		SubjectCode: "BI",
		SubjectName: "Bahasa Indonesia",
		Items: []jurnalnilai.ScoreInput{
			{ColumnID: c1.ID, StudentSsoID: "stu-1", StudentNISN: "001", StudentName: "Ani", Score: &s80},
			{ColumnID: c2.ID, StudentSsoID: "stu-1", StudentNISN: "001", StudentName: "Ani", Score: &s90},
			{ColumnID: c1.ID, StudentSsoID: "stu-2", StudentNISN: "002", StudentName: "Budi", Score: &s70},
		},
	})
	if err != nil {
		t.Fatalf("bulk save error: %v", err)
	}
	if len(grid.Rows) != 2 || grid.Rows[0].Average == nil || *grid.Rows[0].Average != 85 {
		t.Fatalf("unexpected grid average for Ani: %+v", grid.Rows)
	}

	// Student isolation
	stu1, err := uc.GetMyDailyGrades(ctx, "stu-1", "", "", "")
	if err != nil || stu1.Total != 2 || stu1.Average == nil || *stu1.Average != 85 {
		t.Fatalf("unexpected stu-1 recap: err=%v res=%+v", err, stu1)
	}
	empty, err := uc.GetMyDailyGrades(ctx, "", "", "", "")
	if err != nil || empty.Total != 0 {
		t.Fatalf("expected empty list for blank student identifiers")
	}

	// PDF generation
	pdfBytes, err := jurnalnilai.BuildDailyGradeJournalPDF(grid, "SMP Negeri 1 Prambon", "Pak Hamid", time.Now())
	if err != nil || !strings.HasPrefix(string(pdfBytes), "%PDF-1.4") || !strings.Contains(string(pdfBytes), "%%EOF") {
		t.Fatalf("invalid daily grade pdf: err=%v len=%d", err, len(pdfBytes))
	}
}

type mockRaporSyncer struct {
	synced  []jurnalnilai.RaporSyncPayload
	deleted []string
}

func (m *mockRaporSyncer) SyncGradeDetails(_ context.Context, payload jurnalnilai.RaporSyncPayload) error {
	m.synced = append(m.synced, payload)
	return nil
}

func (m *mockRaporSyncer) DeleteSyncedGradeSource(_ context.Context, sourceRefID, _ string) error {
	m.deleted = append(m.deleted, sourceRefID)
	return nil
}

func TestRaporAutoSync_BulkUpdateDeleteAndManualSync(t *testing.T) {
	ctx := context.Background()
	syncer := &mockRaporSyncer{}
	uc := jurnalnilai.NewUseCaseWithSync(newMockRepo(), syncer)

	c1, err := uc.CreateColumn(ctx, "g1", "Pak Hamid", "GURU", jurnalnilai.SaveColumnRequest{
		ClassName:   "VII-A",
		SubjectCode: "BI",
		SubjectName: "Bahasa Indonesia",
		Title:       "Diskusi 1",
		Category:    jurnalnilai.CategoryDiskusi,
		MaxScore:    50,
	})
	if err != nil {
		t.Fatalf("create column failed: %v", err)
	}

	s40 := 40.0 // 40/50 -> scaled to 80
	grid, err := uc.BulkSaveScores(ctx, "g1", "Pak Hamid", jurnalnilai.BulkSaveScoresRequest{
		ClassName:   "VII-A",
		SubjectCode: "BI",
		SubjectName: "Bahasa Indonesia",
		Items: []jurnalnilai.ScoreInput{
			{ColumnID: c1.ID, StudentSsoID: "stu-1", StudentNISN: "001", StudentName: "Ani", Score: &s40},
		},
	})
	if err != nil {
		t.Fatalf("bulk save failed: %v", err)
	}
	if !grid.RaporSynced || len(syncer.synced) != 1 {
		t.Fatalf("expected RaporSynced=true and 1 sync call, got %+v len=%d", grid.RaporSynced, len(syncer.synced))
	}
	gotItem := syncer.synced[0].Items[0]
	if gotItem.ComponentCode != "KEAKTIFAN" || gotItem.Score == nil || *gotItem.Score != 80 || gotItem.SourceRefID != "jurnal:"+c1.ID {
		t.Fatalf("unexpected synced item: %+v", gotItem)
	}

	// Update column title & category -> deletes old source then re-syncs
	if _, err := uc.UpdateColumn(ctx, "g1", "GURU", c1.ID, jurnalnilai.SaveColumnRequest{
		Title:    "Tugas 1 Revisi",
		Category: jurnalnilai.CategoryTugas,
		MaxScore: 100,
	}); err != nil {
		t.Fatalf("update column failed: %v", err)
	}
	if len(syncer.deleted) != 1 || syncer.deleted[0] != "jurnal:"+c1.ID {
		t.Fatalf("expected old source deleted on column update, got %+v", syncer.deleted)
	}
	if len(syncer.synced) != 2 || syncer.synced[1].Items[0].ComponentCode != "TUGAS" || syncer.synced[1].Items[0].ItemLabel != "Tugas 1 Revisi" {
		t.Fatalf("expected re-sync with updated component/label, got %+v", syncer.synced)
	}

	// Manual sync trigger
	syncUC := uc.(jurnalnilai.RaporSyncUseCase)
	count, err := syncUC.SyncGridToRapor(ctx, "g1", "Pak Hamid", jurnalnilai.GridFilter{
		ClassName:   "VII-A",
		SubjectCode: "BI",
		SubjectName: "Bahasa Indonesia",
	})
	if err != nil || count != 1 {
		t.Fatalf("SyncGridToRapor failed: count=%d err=%v", count, err)
	}

	// Delete column -> deletes synced source
	if err := uc.DeleteColumn(ctx, "g1", "GURU", c1.ID); err != nil {
		t.Fatalf("delete column failed: %v", err)
	}
	if len(syncer.deleted) != 2 || syncer.deleted[1] != "jurnal:"+c1.ID {
		t.Fatalf("expected source deleted on column delete, got %+v", syncer.deleted)
	}
}
