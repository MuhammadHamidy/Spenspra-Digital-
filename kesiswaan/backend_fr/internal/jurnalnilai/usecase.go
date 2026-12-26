package jurnalnilai

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	"math"
	"sort"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/middleware"
)

type useCase struct {
	repo   Repository
	syncer RaporSyncer
}

func NewUseCase(repo Repository) UseCase {
	return NewUseCaseWithSync(repo, nil)
}

func NewUseCaseWithSync(repo Repository, syncer RaporSyncer) UseCase {
	return &useCase{repo: repo, syncer: syncer}
}

func mapCategoryToRaporComponent(cat string) string {
	switch strings.ToUpper(strings.TrimSpace(cat)) {
	case CategoryKeaktifan, CategoryDiskusi:
		return "KEAKTIFAN"
	default:
		return "TUGAS"
	}
}

func scaleScoreTo100(score, maxScore float64) float64 {
	v := score
	if maxScore > 0 && maxScore != 100 {
		v = (score / maxScore) * 100.0
	}
	v = round2(v)
	if v < 0 {
		return 0
	}
	if v > 100 {
		return 100
	}
	return v
}

func newID(prefix string) string {
	b := make([]byte, 8)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%s_%d", prefix, time.Now().UnixNano())
	}
	return prefix + "_" + hex.EncodeToString(b)
}

func defaultAcademicPeriod(now time.Time) (string, string) {
	y := now.Year()
	if now.Month() >= time.July {
		return fmt.Sprintf("%d/%d", y, y+1), "GANJIL"
	}
	return fmt.Sprintf("%d/%d", y-1, y), "GENAP"
}

func normalizeCategory(raw string) string {
	up := strings.ToUpper(strings.TrimSpace(raw))
	switch up {
	case CategoryTugas, CategoryPraktik, CategoryKuis, CategoryProyek, CategoryDiskusi, CategoryKeaktifan, CategoryLainnya:
		return up
	default:
		if up == "" {
			return CategoryTugas
		}
		return CategoryLainnya
	}
}

func normalizeDate(raw string) (string, error) {
	clean := strings.TrimSpace(raw)
	if clean == "" {
		return time.Now().Format("2006-01-02"), nil
	}
	if _, err := time.Parse("2006-01-02", clean); err != nil {
		return "", errors.New("format tanggal penilaian harus YYYY-MM-DD")
	}
	return clean, nil
}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}

func canModifyColumn(col *DailyGradeColumn, actorID, actorRole string) bool {
	if col == nil {
		return false
	}
	if actorID != "" && strings.TrimSpace(col.TeacherSsoID) == strings.TrimSpace(actorID) {
		return true
	}
	role := strings.ToUpper(strings.TrimSpace(actorRole))
	if role == "SUPER_ADMIN" {
		return true
	}
	return middleware.CanManageDiscipline(role)
}

func (u *useCase) GetGrid(ctx context.Context, filter GridFilter) (*DailyGradeGridResponse, error) {
	cols, err := u.repo.ListColumns(ctx, filter)
	if err != nil {
		return nil, err
	}
	if cols == nil {
		cols = []DailyGradeColumn{}
	}

	colIDs := make([]string, 0, len(cols))
	for _, c := range cols {
		colIDs = append(colIDs, c.ID)
	}
	entries, err := u.repo.ListEntriesByColumnIDs(ctx, colIDs)
	if err != nil {
		return nil, err
	}

	rowMap := make(map[string]*StudentDailyGradeRow)
	for _, e := range entries {
		key := strings.TrimSpace(e.StudentSsoID)
		if key == "" {
			key = "nisn:" + strings.TrimSpace(e.StudentNISN)
		}
		if key == "nisn:" {
			continue
		}
		row, ok := rowMap[key]
		if !ok {
			row = &StudentDailyGradeRow{
				StudentSsoID: e.StudentSsoID,
				StudentNISN:  e.StudentNISN,
				StudentName:  e.StudentName,
				ClassName:    e.ClassName,
				Scores:       make(map[string]*float64),
				Notes:        make(map[string]string),
			}
			rowMap[key] = row
		}
		if e.StudentName != "" && row.StudentName == "" {
			row.StudentName = e.StudentName
		}
		if e.Score != nil {
			val := *e.Score
			row.Scores[e.ColumnID] = &val
		}
		if strings.TrimSpace(e.Note) != "" {
			row.Notes[e.ColumnID] = e.Note
		}
	}

	rows := make([]StudentDailyGradeRow, 0, len(rowMap))
	for _, r := range rowMap {
		sum := 0.0
		cnt := 0
		for _, c := range cols {
			if sc, ok := r.Scores[c.ID]; ok && sc != nil {
				sum += *sc
				cnt++
			}
		}
		r.GradedCount = cnt
		if cnt > 0 {
			avg := round2(sum / float64(cnt))
			r.Average = &avg
		}
		rows = append(rows, *r)
	}

	sort.Slice(rows, func(i, j int) bool {
		return strings.ToLower(rows[i].StudentName) < strings.ToLower(rows[j].StudentName)
	})

	return &DailyGradeGridResponse{
		Scope:   filter,
		Columns: cols,
		Rows:    rows,
	}, nil
}

func (u *useCase) CreateColumn(ctx context.Context, actorID, actorName, actorRole string, req SaveColumnRequest) (*DailyGradeColumn, error) {
	title := strings.TrimSpace(req.Title)
	if title == "" {
		return nil, errors.New("nama kolom penilaian (misal: Tugas 1, Praktik) wajib diisi")
	}
	className := strings.TrimSpace(req.ClassName)
	if className == "" {
		return nil, errors.New("kelas wajib dipilih")
	}
	subjCode := strings.TrimSpace(req.SubjectCode)
	subjName := strings.TrimSpace(req.SubjectName)
	if subjCode == "" && subjName == "" {
		return nil, errors.New("mata pelajaran wajib dipilih")
	}
	if subjName == "" {
		subjName = subjCode
	}
	if subjCode == "" {
		subjCode = subjName
	}

	assessDate, err := normalizeDate(req.AssessmentDate)
	if err != nil {
		return nil, err
	}

	maxScore := req.MaxScore
	if maxScore <= 0 {
		maxScore = 100
	}

	now := time.Now()
	defYear, defSem := defaultAcademicPeriod(now)
	year := strings.TrimSpace(req.AcademicYear)
	if year == "" {
		year = defYear
	}
	sem := strings.ToUpper(strings.TrimSpace(req.Semester))
	if sem == "" {
		sem = defSem
	}

	teacherName := strings.TrimSpace(actorName)
	if teacherName == "" {
		teacherName = "Guru"
	}

	order := req.DisplayOrder
	if order <= 0 {
		existing, _ := u.repo.ListColumns(ctx, GridFilter{
			AcademicYear: year,
			Semester:     sem,
			ClassName:    className,
			SubjectCode:  subjCode,
		})
		order = len(existing) + 1
	}

	col := &DailyGradeColumn{
		ID:             newID("dgc"),
		AcademicYear:   year,
		Semester:       sem,
		ClassName:      className,
		SubjectCode:    subjCode,
		SubjectName:    subjName,
		Title:          title,
		Category:       normalizeCategory(req.Category),
		AssessmentDate: assessDate,
		MaxScore:       maxScore,
		Notes:          strings.TrimSpace(req.Notes),
		TeacherSsoID:   strings.TrimSpace(actorID),
		TeacherName:    teacherName,
		DisplayOrder:   order,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	if err := u.repo.CreateColumn(ctx, col); err != nil {
		return nil, err
	}
	return col, nil
}

func (u *useCase) UpdateColumn(ctx context.Context, actorID, actorRole, id string, req SaveColumnRequest) (*DailyGradeColumn, error) {
	col, err := u.repo.GetColumnByID(ctx, strings.TrimSpace(id))
	if err != nil {
		return nil, err
	}
	if col == nil {
		return nil, errors.New("kolom penilaian tidak ditemukan")
	}
	if !canModifyColumn(col, actorID, actorRole) {
		return nil, errors.New("anda hanya dapat mengubah kolom penilaian yang anda buat sendiri")
	}

	oldTitle := col.Title
	oldCat := col.Category
	oldMaxScore := col.MaxScore

	title := strings.TrimSpace(req.Title)
	if title == "" {
		return nil, errors.New("nama kolom penilaian wajib diisi")
	}
	col.Title = title
	if strings.TrimSpace(req.Category) != "" {
		col.Category = normalizeCategory(req.Category)
	}
	if strings.TrimSpace(req.AssessmentDate) != "" {
		dt, err := normalizeDate(req.AssessmentDate)
		if err != nil {
			return nil, err
		}
		col.AssessmentDate = dt
	}
	if req.MaxScore > 0 {
		col.MaxScore = req.MaxScore
	}
	col.Notes = strings.TrimSpace(req.Notes)
	if req.DisplayOrder > 0 {
		col.DisplayOrder = req.DisplayOrder
	}
	col.UpdatedAt = time.Now()
	if err := u.repo.UpdateColumn(ctx, col); err != nil {
		return nil, err
	}
	if u.syncer != nil && (oldTitle != col.Title || mapCategoryToRaporComponent(oldCat) != mapCategoryToRaporComponent(col.Category) || oldMaxScore != col.MaxScore) {
		srcRef := "jurnal:" + col.ID
		if err := u.syncer.DeleteSyncedGradeSource(ctx, srcRef, ""); err != nil {
			log.Printf("[jurnalnilai->rapor] peringatan gagal hapus sumber lama %s: %v", srcRef, err)
		}
		entries, err := u.repo.ListEntriesByColumnIDs(ctx, []string{col.ID})
		if err == nil && len(entries) > 0 {
			compCode := mapCategoryToRaporComponent(col.Category)
			items := make([]RaporSyncItem, 0, len(entries))
			for _, e := range entries {
				if e.Score == nil {
					continue
				}
				sc := scaleScoreTo100(*e.Score, col.MaxScore)
				items = append(items, RaporSyncItem{
					StudentID:     strings.TrimSpace(e.StudentSsoID),
					StudentNISN:   strings.TrimSpace(e.StudentNISN),
					StudentName:   strings.TrimSpace(e.StudentName),
					ClassName:     strings.TrimSpace(col.ClassName),
					ComponentCode: compCode,
					ItemLabel:     col.Title,
					Score:         &sc,
					SourceRefID:   srcRef,
				})
			}
			if len(items) > 0 {
				if err := u.syncer.SyncGradeDetails(ctx, RaporSyncPayload{
					AcademicYear: col.AcademicYear,
					Semester:     col.Semester,
					SubjectCode:  col.SubjectCode,
					SubjectName:  col.SubjectName,
					ClassName:    col.ClassName,
					TeacherID:    strings.TrimSpace(actorID),
					TeacherName:  col.TeacherName,
					Items:        items,
				}); err != nil {
					log.Printf("[jurnalnilai->rapor] peringatan gagal sinkron ulang kolom %s: %v", col.ID, err)
				}
			}
		}
	}
	return col, nil
}

func (u *useCase) DeleteColumn(ctx context.Context, actorID, actorRole, id string) error {
	cleanID := strings.TrimSpace(id)
	col, err := u.repo.GetColumnByID(ctx, cleanID)
	if err != nil {
		return err
	}
	if col == nil {
		return errors.New("kolom penilaian tidak ditemukan")
	}
	if !canModifyColumn(col, actorID, actorRole) {
		return errors.New("anda hanya dapat menghapus kolom penilaian yang anda buat sendiri")
	}
	if err := u.repo.DeleteColumnWithEntries(ctx, cleanID); err != nil {
		return err
	}
	if u.syncer != nil {
		if err := u.syncer.DeleteSyncedGradeSource(ctx, "jurnal:"+cleanID, ""); err != nil {
			log.Printf("[jurnalnilai->rapor] peringatan gagal hapus sumber kolom %s: %v", cleanID, err)
		}
	}
	return nil
}

func (u *useCase) BulkSaveScores(ctx context.Context, actorID, actorName string, req BulkSaveScoresRequest) (*DailyGradeGridResponse, error) {
	colCache := make(map[string]*DailyGradeColumn)
	toUpsert := make([]*DailyGradeEntry, 0, len(req.Items))

	for _, it := range req.Items {
		colID := strings.TrimSpace(it.ColumnID)
		if colID == "" {
			continue
		}
		col, ok := colCache[colID]
		if !ok {
			found, err := u.repo.GetColumnByID(ctx, colID)
			if err != nil {
				return nil, err
			}
			if found == nil {
				return nil, fmt.Errorf("kolom penilaian %s tidak ditemukan", colID)
			}
			col = found
			colCache[colID] = col
		}

		maxScore := col.MaxScore
		if maxScore <= 0 {
			maxScore = 100
		}
		var scorePtr *float64
		if it.Score != nil {
			val := round2(*it.Score)
			if val < 0 || val > maxScore {
				return nil, fmt.Errorf("nilai '%s' untuk %s harus berada di rentang 0 sampai %.0f", col.Title, it.StudentName, maxScore)
			}
			scorePtr = &val
		}

		recName := strings.TrimSpace(actorName)
		if recName == "" {
			recName = "Guru"
		}

		toUpsert = append(toUpsert, &DailyGradeEntry{
			ID:              newID("dge"),
			ColumnID:        col.ID,
			AcademicYear:    col.AcademicYear,
			Semester:        col.Semester,
			ClassName:       col.ClassName,
			SubjectCode:     col.SubjectCode,
			SubjectName:     col.SubjectName,
			StudentSsoID:    strings.TrimSpace(it.StudentSsoID),
			StudentNISN:     strings.TrimSpace(it.StudentNISN),
			StudentName:     strings.TrimSpace(it.StudentName),
			Score:           scorePtr,
			Note:            strings.TrimSpace(it.Note),
			RecordedBySsoID: strings.TrimSpace(actorID),
			RecordedByName:  recName,
		})
	}

	if err := u.repo.UpsertEntries(ctx, toUpsert); err != nil {
		return nil, err
	}

	grid, err := u.GetGrid(ctx, GridFilter{
		AcademicYear: req.AcademicYear,
		Semester:     req.Semester,
		ClassName:    req.ClassName,
		SubjectCode:  req.SubjectCode,
		SubjectName:  req.SubjectName,
	})
	if err != nil {
		return nil, err
	}

	if u.syncer != nil {
		syncItems := u.buildSyncItemsFromGrid(grid)
		// Pastikan penghapusan nilai (Score == nil) dari request ikut disinkronkan ke e-Rapor
		for _, it := range req.Items {
			if it.Score != nil {
				continue
			}
			col, ok := colCache[strings.TrimSpace(it.ColumnID)]
			if !ok || col == nil {
				continue
			}
			syncItems = append(syncItems, RaporSyncItem{
				StudentID:     strings.TrimSpace(it.StudentSsoID),
				StudentNISN:   strings.TrimSpace(it.StudentNISN),
				StudentName:   strings.TrimSpace(it.StudentName),
				ClassName:     strings.TrimSpace(col.ClassName),
				ComponentCode: mapCategoryToRaporComponent(col.Category),
				ItemLabel:     col.Title,
				Score:         nil,
				SourceRefID:   "jurnal:" + col.ID,
			})
		}
		if len(syncItems) > 0 {
			recName := strings.TrimSpace(actorName)
			if recName == "" {
				recName = "Guru"
			}
			syncErr := u.syncer.SyncGradeDetails(ctx, RaporSyncPayload{
				AcademicYear: req.AcademicYear,
				Semester:     req.Semester,
				SubjectCode:  req.SubjectCode,
				SubjectName:  req.SubjectName,
				ClassName:    req.ClassName,
				TeacherID:    strings.TrimSpace(actorID),
				TeacherName:  recName,
				Items:        syncItems,
			})
			if syncErr != nil {
				log.Printf("[jurnalnilai->rapor] gagal sinkron nilai ke e-Rapor: %v", syncErr)
				grid.RaporSyncError = syncErr.Error()
			} else {
				grid.RaporSynced = true
			}
		}
	}

	return grid, nil
}

func (u *useCase) buildSyncItemsFromGrid(grid *DailyGradeGridResponse) []RaporSyncItem {
	if grid == nil || len(grid.Columns) == 0 || len(grid.Rows) == 0 {
		return nil
	}
	items := make([]RaporSyncItem, 0)
	for _, col := range grid.Columns {
		compCode := mapCategoryToRaporComponent(col.Category)
		srcRef := "jurnal:" + col.ID
		for _, row := range grid.Rows {
			scPtr, ok := row.Scores[col.ID]
			if !ok || scPtr == nil {
				continue
			}
			sc := scaleScoreTo100(*scPtr, col.MaxScore)
			items = append(items, RaporSyncItem{
				StudentID:     strings.TrimSpace(row.StudentSsoID),
				StudentNISN:   strings.TrimSpace(row.StudentNISN),
				StudentName:   strings.TrimSpace(row.StudentName),
				ClassName:     strings.TrimSpace(col.ClassName),
				ComponentCode: compCode,
				ItemLabel:     col.Title,
				Score:         &sc,
				SourceRefID:   srcRef,
			})
		}
	}
	return items
}

func (u *useCase) SyncGridToRapor(ctx context.Context, actorID, actorName string, filter GridFilter) (int, error) {
	if u.syncer == nil {
		return 0, errors.New("integrasi sinkronisasi e-Rapor belum diaktifkan")
	}
	grid, err := u.GetGrid(ctx, filter)
	if err != nil {
		return 0, err
	}
	items := u.buildSyncItemsFromGrid(grid)
	if len(items) == 0 {
		return 0, nil
	}
	recName := strings.TrimSpace(actorName)
	if recName == "" {
		recName = "Guru"
	}
	if err := u.syncer.SyncGradeDetails(ctx, RaporSyncPayload{
		AcademicYear: filter.AcademicYear,
		Semester:     filter.Semester,
		SubjectCode:  filter.SubjectCode,
		SubjectName:  filter.SubjectName,
		ClassName:    filter.ClassName,
		TeacherID:    strings.TrimSpace(actorID),
		TeacherName:  recName,
		Items:        items,
	}); err != nil {
		return 0, err
	}
	return len(items), nil
}

func (u *useCase) GetMyDailyGrades(ctx context.Context, studentSsoID, nisn, academicYear, semester string) (*StudentMyDailyGradesResponse, error) {
	items, err := u.repo.ListStudentItems(ctx, studentSsoID, nisn, academicYear, semester)
	if err != nil {
		return nil, err
	}
	if items == nil {
		items = []StudentDailyGradeItem{}
	}
	sum := 0.0
	cnt := 0
	for _, it := range items {
		if it.Score != nil {
			sum += *it.Score
			cnt++
		}
	}
	var avg *float64
	if cnt > 0 {
		v := round2(sum / float64(cnt))
		avg = &v
	}
	return &StudentMyDailyGradesResponse{
		Total:   len(items),
		Average: avg,
		Items:   items,
	}, nil
}
