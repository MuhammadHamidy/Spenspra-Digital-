package main

import (
	"context"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type tableStat struct {
	Name       string
	SourceRows int64
	TargetRows int64
	CopiedRows int64
	Status     string
}

func envOrDefault(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func ensureTargetSchema(ctx context.Context, dst *pgxpool.Pool) error {
	const ddl = `
CREATE SCHEMA IF NOT EXISTS kurikulum;
CREATE SCHEMA IF NOT EXISTS presensi;

CREATE TABLE IF NOT EXISTS kurikulum.teaching_documents (
    id                  VARCHAR(64)  PRIMARY KEY,
    academic_year       VARCHAR(20)  NOT NULL DEFAULT '2026/2027',
    semester            VARCHAR(20)  NOT NULL DEFAULT 'GANJIL',
    subject_code        VARCHAR(100) NOT NULL,
    subject_name        VARCHAR(200) NOT NULL DEFAULT '',
    grade_level         VARCHAR(20)  NOT NULL DEFAULT '7',
    class_targets       TEXT         NOT NULL DEFAULT '',
    teacher_sso_id      VARCHAR(100) NOT NULL,
    teacher_name        VARCHAR(200) NOT NULL DEFAULT '',
    doc_type            VARCHAR(30)  NOT NULL DEFAULT 'RPP',
    title               VARCHAR(255) NOT NULL,
    content_json        JSONB        NOT NULL DEFAULT '{}'::jsonb,
    exported_file_path  TEXT         NOT NULL DEFAULT '',
    status              VARCHAR(20)  NOT NULL DEFAULT 'DRAFT',
    is_shared_reference BOOLEAN      NOT NULL DEFAULT TRUE,
    ai_generated        BOOLEAN      NOT NULL DEFAULT FALSE,
    ai_provider         VARCHAR(40)  NOT NULL DEFAULT '',
    ai_tokens_used      INT          NOT NULL DEFAULT 0,
    version             INT          NOT NULL DEFAULT 1,
    parent_doc_id       VARCHAR(64)  NULL,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kurikulum.document_assignments (
    id                 VARCHAR(64)  PRIMARY KEY,
    title              VARCHAR(255) NOT NULL,
    description        TEXT         NOT NULL DEFAULT '',
    academic_year      VARCHAR(32)  NOT NULL DEFAULT '',
    semester           VARCHAR(16)  NOT NULL DEFAULT '1',
    required_doc_types JSONB        NOT NULL DEFAULT '[]'::jsonb,
    target_scope       VARCHAR(32)  NOT NULL DEFAULT 'ALL_TEACHERS',
    target_teacher_ids JSONB        NOT NULL DEFAULT '[]'::jsonb,
    subject_code       VARCHAR(64)  NOT NULL DEFAULT '',
    grade_level        VARCHAR(16)  NOT NULL DEFAULT '',
    due_date           TIMESTAMPTZ  NOT NULL,
    require_published  BOOLEAN      NOT NULL DEFAULT FALSE,
    is_active          BOOLEAN      NOT NULL DEFAULT TRUE,
    created_by_sso_id  VARCHAR(128) NOT NULL DEFAULT '',
    created_by_name    VARCHAR(255) NOT NULL DEFAULT '',
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kurikulum.assignment_reminders (
    id                VARCHAR(64)  PRIMARY KEY,
    assignment_id     VARCHAR(64)  NOT NULL REFERENCES kurikulum.document_assignments(id) ON DELETE CASCADE,
    teacher_sso_id    VARCHAR(128) NOT NULL DEFAULT '',
    teacher_name      VARCHAR(255) NOT NULL DEFAULT '',
    teacher_phone     VARCHAR(64)  NOT NULL DEFAULT '',
    missing_doc_types JSONB        NOT NULL DEFAULT '[]'::jsonb,
    message           TEXT         NOT NULL DEFAULT '',
    channel           VARCHAR(32)  NOT NULL DEFAULT 'IN_APP',
    wa_status         VARCHAR(32)  NOT NULL DEFAULT 'SKIPPED',
    wa_error          TEXT         NOT NULL DEFAULT '',
    sent_by_sso_id    VARCHAR(128) NOT NULL DEFAULT '',
    sent_by_name      VARCHAR(255) NOT NULL DEFAULT '',
    sent_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    read_at           TIMESTAMPTZ  NULL
);

CREATE TABLE IF NOT EXISTS presensi.lesson_schedules (
    id             VARCHAR(64)  PRIMARY KEY,
    academic_year  VARCHAR(20)  NOT NULL DEFAULT '2026/2027',
    semester       VARCHAR(20)  NOT NULL DEFAULT 'GANJIL',
    day_of_week    INT          NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
    period_number  INT          NOT NULL CHECK (period_number >= 1),
    start_time     VARCHAR(10)  NOT NULL DEFAULT '07:00',
    end_time       VARCHAR(10)  NOT NULL DEFAULT '07:40',
    class_name     VARCHAR(50)  NOT NULL,
    subject_code   VARCHAR(100) NOT NULL,
    subject_name   VARCHAR(200) NOT NULL DEFAULT '',
    teacher_sso_id VARCHAR(100) NOT NULL,
    teacher_name   VARCHAR(200) NOT NULL DEFAULT '',
    room_name      VARCHAR(80)  NOT NULL DEFAULT '',
    is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_presensi_lesson_schedule UNIQUE (academic_year, semester, day_of_week, period_number, class_name)
);

CREATE TABLE IF NOT EXISTS presensi.duty_teacher_schedules (
    id             VARCHAR(64)  PRIMARY KEY,
    academic_year  VARCHAR(20)  NOT NULL DEFAULT '2026/2027',
    semester       VARCHAR(20)  NOT NULL DEFAULT 'GANJIL',
    day_of_week    INT          NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
    teacher_sso_id VARCHAR(100) NOT NULL,
    teacher_name   VARCHAR(200) NOT NULL DEFAULT '',
    notes          TEXT         NOT NULL DEFAULT '',
    is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_presensi_duty_teacher UNIQUE (academic_year, semester, day_of_week, teacher_sso_id)
);

CREATE TABLE IF NOT EXISTS presensi.lesson_journals (
    id                       VARCHAR(64)  PRIMARY KEY,
    schedule_id              VARCHAR(64)  NULL,
    teaching_doc_id          VARCHAR(64)  NULL,
    academic_year            VARCHAR(20)  NOT NULL DEFAULT '2026/2027',
    semester                 VARCHAR(20)  NOT NULL DEFAULT 'GANJIL',
    session_date             VARCHAR(10)  NOT NULL,
    day_of_week              INT          NOT NULL DEFAULT 1,
    period_number            INT          NOT NULL DEFAULT 1,
    start_time               VARCHAR(10)  NOT NULL DEFAULT '',
    end_time                 VARCHAR(10)  NOT NULL DEFAULT '',
    class_name               VARCHAR(50)  NOT NULL,
    subject_code             VARCHAR(100) NOT NULL,
    subject_name             VARCHAR(200) NOT NULL DEFAULT '',
    scheduled_teacher_id     VARCHAR(100) NOT NULL DEFAULT '',
    scheduled_teacher_name   VARCHAR(200) NOT NULL DEFAULT '',
    recorded_by_teacher_id   VARCHAR(100) NOT NULL,
    recorded_by_teacher_name VARCHAR(200) NOT NULL DEFAULT '',
    is_substitute            BOOLEAN      NOT NULL DEFAULT FALSE,
    substitute_reason        TEXT         NOT NULL DEFAULT '',
    topic_summary            TEXT         NOT NULL DEFAULT '',
    cp_tp_ref                TEXT         NOT NULL DEFAULT '',
    status                   VARCHAR(20)  NOT NULL DEFAULT 'OPEN',
    created_at               TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at               TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS presensi.lesson_attendances (
    id             VARCHAR(64)  PRIMARY KEY,
    journal_id     VARCHAR(64)  NOT NULL REFERENCES presensi.lesson_journals(id) ON DELETE CASCADE,
    student_sso_id VARCHAR(100) NOT NULL,
    student_nisn   VARCHAR(50)  NOT NULL DEFAULT '',
    student_name   VARCHAR(200) NOT NULL DEFAULT '',
    status         VARCHAR(20)  NOT NULL DEFAULT 'HADIR',
    reason_note    TEXT         NOT NULL DEFAULT '',
    recorded_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_by     VARCHAR(100) NOT NULL DEFAULT '',
    CONSTRAINT uq_presensi_lesson_att UNIQUE (journal_id, student_sso_id)
);

CREATE TABLE IF NOT EXISTS presensi.parent_wa_schedules (
    day_of_week    INT          PRIMARY KEY CHECK (day_of_week BETWEEN 1 AND 6),
    dismissal_time VARCHAR(5)   NOT NULL DEFAULT '14:30',
    is_enabled     BOOLEAN      NOT NULL DEFAULT TRUE,
    updated_by     VARCHAR(100) NOT NULL DEFAULT '',
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS presensi.parent_wa_logs (
    id                VARCHAR(64)  PRIMARY KEY,
    student_sso_id    VARCHAR(100) NOT NULL,
    student_nisn      VARCHAR(50)  NOT NULL DEFAULT '',
    student_name      VARCHAR(200) NOT NULL DEFAULT '',
    class_name        VARCHAR(50)  NOT NULL DEFAULT '',
    report_date       VARCHAR(10)  NOT NULL,
    parent_name       VARCHAR(150) NOT NULL DEFAULT '',
    parent_phone      VARCHAR(30)  NOT NULL DEFAULT '',
    summary_payload   JSONB        NOT NULL DEFAULT '{}'::jsonb,
    message_text      TEXT         NOT NULL DEFAULT '',
    has_absence_alert BOOLEAN      NOT NULL DEFAULT FALSE,
    status            VARCHAR(20)  NOT NULL DEFAULT 'QUEUED',
    error_message     TEXT         NOT NULL DEFAULT '',
    provider          VARCHAR(40)  NOT NULL DEFAULT 'FONNTE',
    retry_count       INT          NOT NULL DEFAULT 0,
    sent_at           TIMESTAMPTZ  NULL,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_parent_wa_log_student_date UNIQUE (student_sso_id, report_date)
);

CREATE TABLE IF NOT EXISTS presensi.qr_sessions (
    id             VARCHAR(64)  PRIMARY KEY,
    class_id       VARCHAR(100) NOT NULL,
    class_name     VARCHAR(100) NOT NULL DEFAULT '',
    course_id      VARCHAR(100) NOT NULL DEFAULT '',
    course_name    VARCHAR(200) NOT NULL DEFAULT '',
    teacher_id     VARCHAR(100) NOT NULL DEFAULT '',
    teacher_name   VARCHAR(200) NOT NULL DEFAULT '',
    session_number INT          NOT NULL DEFAULT 1,
    topic          VARCHAR(200) NOT NULL DEFAULT '',
    session_date   VARCHAR(20)  NOT NULL,
    start_time     VARCHAR(10)  NOT NULL DEFAULT '',
    end_time       VARCHAR(10)  NOT NULL DEFAULT '',
    status         VARCHAR(20)  NOT NULL DEFAULT 'OPEN',
    session_token  VARCHAR(100) NOT NULL DEFAULT '',
    opened_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    late_cutoff_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    closed_at      TIMESTAMPTZ  NULL,
    total_students INT          NOT NULL DEFAULT 0,
    total_present  INT          NOT NULL DEFAULT 0,
    total_late     INT          NOT NULL DEFAULT 0,
    total_alpha    INT          NOT NULL DEFAULT 0,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS presensi.qr_attendances (
    id             VARCHAR(64)  PRIMARY KEY,
    session_id     VARCHAR(64)  NOT NULL REFERENCES presensi.qr_sessions(id) ON DELETE CASCADE,
    student_id     VARCHAR(100) NOT NULL,
    student_nisn   VARCHAR(50)  NOT NULL DEFAULT '',
    student_name   VARCHAR(200) NOT NULL DEFAULT '',
    class_name     VARCHAR(100) NOT NULL DEFAULT '',
    timestamp      TIMESTAMPTZ  NULL,
    status         VARCHAR(20)  NOT NULL DEFAULT 'PENDING',
    method         VARCHAR(30)  NOT NULL DEFAULT 'QR_CODE',
    is_manual_edit BOOLEAN      NOT NULL DEFAULT FALSE,
    edited_by      VARCHAR(100) NOT NULL DEFAULT '',
    notes          TEXT         NOT NULL DEFAULT '',
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_presensi_qr_att UNIQUE (session_id, student_id)
);
`
	_, err := dst.Exec(ctx, ddl)
	return err
}

func tableExists(ctx context.Context, pool *pgxpool.Pool, qualifiedName string) (bool, error) {
	var reg *string
	err := pool.QueryRow(ctx, `SELECT to_regclass($1)::text`, qualifiedName).Scan(&reg)
	if err != nil {
		return false, err
	}
	return reg != nil && strings.TrimSpace(*reg) != "", nil
}

func countRows(ctx context.Context, pool *pgxpool.Pool, qualifiedName string) (int64, error) {
	var count int64
	err := pool.QueryRow(ctx, fmt.Sprintf(`SELECT COUNT(*) FROM %s`, qualifiedName)).Scan(&count)
	return count, err
}

func copyTableRows(
	ctx context.Context,
	src, dst *pgxpool.Pool,
	srcTable, dstTable, selectSQL, insertSQL string,
	dryRun bool,
) (tableStat, error) {
	stat := tableStat{Name: dstTable}

	srcOk, err := tableExists(ctx, src, srcTable)
	if err != nil {
		return stat, err
	}
	dstOk, err := tableExists(ctx, dst, dstTable)
	if err != nil {
		return stat, err
	}
	if !srcOk {
		stat.Status = "SKIP_SRC_MISSING"
		if dstOk {
			stat.TargetRows, _ = countRows(ctx, dst, dstTable)
		}
		return stat, nil
	}
	stat.SourceRows, err = countRows(ctx, src, srcTable)
	if err != nil {
		return stat, err
	}
	if dstOk {
		stat.TargetRows, err = countRows(ctx, dst, dstTable)
		if err != nil {
			return stat, err
		}
	}

	if dryRun {
		stat.Status = "DRY_RUN"
		return stat, nil
	}

	rows, err := src.Query(ctx, selectSQL)
	if err != nil {
		return stat, fmt.Errorf("query %s: %w", srcTable, err)
	}
	defer rows.Close()

	fieldCount := len(rows.FieldDescriptions())
	batch := &pgx.Batch{}
	var scanned int64

	for rows.Next() {
		vals := make([]any, fieldCount)
		ptrs := make([]any, fieldCount)
		for i := range vals {
			ptrs[i] = &vals[i]
		}
		if err := rows.Scan(ptrs...); err != nil {
			return stat, fmt.Errorf("scan %s: %w", srcTable, err)
		}
		batch.Queue(insertSQL, vals...)
		scanned++
	}
	if err := rows.Err(); err != nil {
		return stat, err
	}

	if batch.Len() > 0 {
		br := dst.SendBatch(ctx, batch)
		for i := int64(0); i < scanned; i++ {
			tag, execErr := br.Exec()
			if execErr != nil {
				_ = br.Close()
				return stat, fmt.Errorf("insert %s row %d: %w", dstTable, i, execErr)
			}
			stat.CopiedRows += tag.RowsAffected()
		}
		if err := br.Close(); err != nil {
			return stat, err
		}
	}

	stat.TargetRows, err = countRows(ctx, dst, dstTable)
	if err != nil {
		return stat, err
	}
	if stat.TargetRows >= stat.SourceRows {
		stat.Status = "OK"
	} else {
		stat.Status = "MISMATCH"
	}
	return stat, nil
}

func copyDirectoryFiles(srcDir, dstDir string, dryRun bool) (int, int, error) {
	if _, err := os.Stat(srcDir); os.IsNotExist(err) {
		return 0, 0, nil
	}
	var totalFiles, copiedFiles int
	err := filepath.WalkDir(srcDir, func(path string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if d.IsDir() {
			return nil
		}
		totalFiles++
		rel, err := filepath.Rel(srcDir, path)
		if err != nil {
			return err
		}
		targetPath := filepath.Join(dstDir, rel)
		srcInfo, err := d.Info()
		if err != nil {
			return err
		}
		if dstInfo, statErr := os.Stat(targetPath); statErr == nil && dstInfo.Size() == srcInfo.Size() {
			return nil
		}
		if dryRun {
			copiedFiles++
			return nil
		}
		if err := os.MkdirAll(filepath.Dir(targetPath), 0o755); err != nil {
			return err
		}
		in, err := os.Open(path)
		if err != nil {
			return err
		}
		defer in.Close()

		out, err := os.Create(targetPath)
		if err != nil {
			return err
		}
		if _, err := io.Copy(out, in); err != nil {
			_ = out.Close()
			return err
		}
		if err := out.Close(); err != nil {
			return err
		}
		copiedFiles++
		return nil
	})
	return totalFiles, copiedFiles, err
}

func main() {
	dryRun := flag.Bool("dry-run", false, "Tampilkan jumlah data sumber dan target tanpa menulis perubahan")
	verifyOnly := flag.Bool("verify-only", false, "Hanya verifikasi kelengkapan data & file di Kesiswaan terhadap Rapor")
	flag.Parse()

	raporURL := envOrDefault("RAPOR_POSTGRES_URL", "postgres://postgres:postgres@127.0.0.1:5435/presdig_rapor?sslmode=disable")
	kesiswaanURL := envOrDefault("KESISWAAN_POSTGRES_URL", "postgres://postgres:postgres@127.0.0.1:5435/presdig_kesiswaan?sslmode=disable")
	raporUploadRoot := envOrDefault("RAPOR_UPLOAD_ROOT", filepath.Join("..", "..", "rapor", "backend_fr", "rapor", "uploads"))
	kesiswaanUploadRoot := envOrDefault("KESISWAAN_UPLOAD_ROOT", "uploads")
	raporExportDir := envOrDefault("RAPOR_EXPORT_DIR", filepath.Join("..", "..", "rapor", "backend_fr", "rapor", "storage", "kurikulum_exports"))
	kesiswaanExportDir := envOrDefault("KESISWAAN_EXPORT_DIR", filepath.Join("storage", "kurikulum_exports"))

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	srcPool, err := pgxpool.New(ctx, raporURL)
	if err != nil {
		log.Fatalf("gagal membuka pool DB Rapor: %v", err)
	}
	defer srcPool.Close()

	dstPool, err := pgxpool.New(ctx, kesiswaanURL)
	if err != nil {
		log.Fatalf("gagal membuka pool DB Kesiswaan: %v", err)
	}
	defer dstPool.Close()

	if err := srcPool.Ping(ctx); err != nil {
		log.Fatalf("gagal koneksi ke DB Rapor: %v", err)
	}
	if err := dstPool.Ping(ctx); err != nil {
		log.Fatalf("gagal koneksi ke DB Kesiswaan: %v", err)
	}

	if !*dryRun && !*verifyOnly {
		if err := ensureTargetSchema(ctx, dstPool); err != nil {
			log.Fatalf("gagal memastikan schema target di Kesiswaan: %v", err)
		}
	}

	type copySpec struct {
		srcTable  string
		dstTable  string
		selectSQL string
		insertSQL string
	}

	specs := []copySpec{
		{
			srcTable: "kurikulum.teaching_documents",
			dstTable: "kurikulum.teaching_documents",
			selectSQL: `SELECT id, academic_year, semester, subject_code, subject_name, grade_level,
				class_targets, teacher_sso_id, teacher_name, doc_type, title, content_json,
				exported_file_path, status, is_shared_reference, ai_generated, ai_provider,
				ai_tokens_used, version, parent_doc_id, created_at, updated_at
				FROM kurikulum.teaching_documents ORDER BY created_at ASC`,
			insertSQL: `INSERT INTO kurikulum.teaching_documents (
				id, academic_year, semester, subject_code, subject_name, grade_level,
				class_targets, teacher_sso_id, teacher_name, doc_type, title, content_json,
				exported_file_path, status, is_shared_reference, ai_generated, ai_provider,
				ai_tokens_used, version, parent_doc_id, created_at, updated_at
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
			ON CONFLICT (id) DO NOTHING`,
		},
		{
			srcTable: "kurikulum.document_assignments",
			dstTable: "kurikulum.document_assignments",
			selectSQL: `SELECT id, title, description, academic_year, semester, required_doc_types,
				target_scope, target_teacher_ids, subject_code, grade_level, due_date,
				require_published, is_active, created_by_sso_id, created_by_name, created_at, updated_at
				FROM kurikulum.document_assignments ORDER BY created_at ASC`,
			insertSQL: `INSERT INTO kurikulum.document_assignments (
				id, title, description, academic_year, semester, required_doc_types,
				target_scope, target_teacher_ids, subject_code, grade_level, due_date,
				require_published, is_active, created_by_sso_id, created_by_name, created_at, updated_at
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
			ON CONFLICT (id) DO NOTHING`,
		},
		{
			srcTable: "kurikulum.assignment_reminders",
			dstTable: "kurikulum.assignment_reminders",
			selectSQL: `SELECT id, assignment_id, teacher_sso_id, teacher_name, teacher_phone,
				missing_doc_types, message, channel, wa_status, wa_error,
				sent_by_sso_id, sent_by_name, sent_at, read_at
				FROM kurikulum.assignment_reminders ORDER BY sent_at ASC`,
			insertSQL: `INSERT INTO kurikulum.assignment_reminders (
				id, assignment_id, teacher_sso_id, teacher_name, teacher_phone,
				missing_doc_types, message, channel, wa_status, wa_error,
				sent_by_sso_id, sent_by_name, sent_at, read_at
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
			ON CONFLICT (id) DO NOTHING`,
		},
		{
			srcTable: "presensi.lesson_schedules",
			dstTable: "presensi.lesson_schedules",
			selectSQL: `SELECT id, academic_year, semester, day_of_week, period_number, start_time, end_time,
				class_name, subject_code, subject_name, teacher_sso_id, teacher_name, room_name,
				is_active, created_at, updated_at
				FROM presensi.lesson_schedules ORDER BY day_of_week, period_number`,
			insertSQL: `INSERT INTO presensi.lesson_schedules (
				id, academic_year, semester, day_of_week, period_number, start_time, end_time,
				class_name, subject_code, subject_name, teacher_sso_id, teacher_name, room_name,
				is_active, created_at, updated_at
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
			ON CONFLICT DO NOTHING`,
		},
		{
			srcTable: "presensi.duty_teacher_schedules",
			dstTable: "presensi.duty_teacher_schedules",
			selectSQL: `SELECT id, academic_year, semester, day_of_week, teacher_sso_id, teacher_name,
				notes, is_active, created_at, updated_at
				FROM presensi.duty_teacher_schedules ORDER BY day_of_week, teacher_name`,
			insertSQL: `INSERT INTO presensi.duty_teacher_schedules (
				id, academic_year, semester, day_of_week, teacher_sso_id, teacher_name,
				notes, is_active, created_at, updated_at
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
			ON CONFLICT DO NOTHING`,
		},
		{
			srcTable: "presensi.lesson_journals",
			dstTable: "presensi.lesson_journals",
			selectSQL: `SELECT id, schedule_id, teaching_doc_id, academic_year, semester, session_date, day_of_week,
				period_number, start_time, end_time, class_name, subject_code, subject_name,
				scheduled_teacher_id, scheduled_teacher_name, recorded_by_teacher_id, recorded_by_teacher_name,
				is_substitute, substitute_reason, topic_summary, cp_tp_ref, status, created_at, updated_at
				FROM presensi.lesson_journals ORDER BY created_at ASC`,
			insertSQL: `INSERT INTO presensi.lesson_journals (
				id, schedule_id, teaching_doc_id, academic_year, semester, session_date, day_of_week,
				period_number, start_time, end_time, class_name, subject_code, subject_name,
				scheduled_teacher_id, scheduled_teacher_name, recorded_by_teacher_id, recorded_by_teacher_name,
				is_substitute, substitute_reason, topic_summary, cp_tp_ref, status, created_at, updated_at
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
			ON CONFLICT (id) DO NOTHING`,
		},
		{
			srcTable: "presensi.lesson_attendances",
			dstTable: "presensi.lesson_attendances",
			selectSQL: `SELECT id, journal_id, student_sso_id, student_nisn, student_name, status,
				reason_note, recorded_at, updated_by
				FROM presensi.lesson_attendances ORDER BY recorded_at ASC`,
			insertSQL: `INSERT INTO presensi.lesson_attendances (
				id, journal_id, student_sso_id, student_nisn, student_name, status,
				reason_note, recorded_at, updated_by
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
			ON CONFLICT DO NOTHING`,
		},
		{
			srcTable: "presensi.parent_wa_schedules",
			dstTable: "presensi.parent_wa_schedules",
			selectSQL: `SELECT day_of_week, dismissal_time, is_enabled, updated_by, updated_at
				FROM presensi.parent_wa_schedules ORDER BY day_of_week ASC`,
			insertSQL: `INSERT INTO presensi.parent_wa_schedules (
				day_of_week, dismissal_time, is_enabled, updated_by, updated_at
			) VALUES ($1,$2,$3,$4,$5)
			ON CONFLICT (day_of_week) DO NOTHING`,
		},
		{
			srcTable: "presensi.parent_wa_logs",
			dstTable: "presensi.parent_wa_logs",
			selectSQL: `SELECT id, student_sso_id, student_nisn, student_name, class_name, report_date,
				parent_name, parent_phone, summary_payload, message_text, has_absence_alert,
				status, error_message, provider, retry_count, sent_at, created_at, updated_at
				FROM presensi.parent_wa_logs ORDER BY created_at ASC`,
			insertSQL: `INSERT INTO presensi.parent_wa_logs (
				id, student_sso_id, student_nisn, student_name, class_name, report_date,
				parent_name, parent_phone, summary_payload, message_text, has_absence_alert,
				status, error_message, provider, retry_count, sent_at, created_at, updated_at
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
			ON CONFLICT DO NOTHING`,
		},
		{
			srcTable: "public.class_sessions",
			dstTable: "presensi.qr_sessions",
			selectSQL: `SELECT cs.id, cs.class_id, COALESCE(c.class_code, ''), COALESCE(c.course_id, ''),
				COALESCE(co.name, ''), COALESCE(cs.teacher_id, ''), COALESCE(t.full_name, ''),
				cs.session_number, COALESCE(cs.topic, ''), COALESCE(TO_CHAR(cs.date, 'YYYY-MM-DD'), ''),
				COALESCE(cs.start_time, ''), COALESCE(cs.end_time, ''), COALESCE(cs.status, 'OPEN'),
				COALESCE(cs.session_token, ''), COALESCE(cs.opened_at, cs.created_at, NOW()),
				COALESCE(cs.late_cutoff_at, cs.opened_at, cs.created_at, NOW()), cs.closed_at,
				COALESCE(cs.total_students, 0), COALESCE(cs.total_present, 0),
				COALESCE(cs.total_late, 0), COALESCE(cs.total_alpha, 0),
				COALESCE(cs.created_at, NOW()), COALESCE(cs.updated_at, NOW())
				FROM public.class_sessions cs
				LEFT JOIN public.classes c ON c.id = cs.class_id
				LEFT JOIN public.courses co ON co.id = c.course_id
				LEFT JOIN public.accounts t ON t.id = cs.teacher_id
				ORDER BY cs.created_at ASC`,
			insertSQL: `INSERT INTO presensi.qr_sessions (
				id, class_id, class_name, course_id, course_name, teacher_id, teacher_name,
				session_number, topic, session_date, start_time, end_time, status,
				session_token, opened_at, late_cutoff_at, closed_at,
				total_students, total_present, total_late, total_alpha, created_at, updated_at
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
			ON CONFLICT (id) DO NOTHING`,
		},
		{
			srcTable: "public.attendances",
			dstTable: "presensi.qr_attendances",
			selectSQL: `SELECT a.id, a.session_id, a.student_id, COALESCE(s.nim_nip, ''), COALESCE(s.full_name, ''),
				COALESCE(c.class_code, ''), a.timestamp, COALESCE(a.status, 'PENDING'),
				COALESCE(a.method, 'QR_CODE'), COALESCE(a.is_manual_edit, FALSE),
				COALESCE(a.edited_by, ''), COALESCE(a.notes, ''),
				COALESCE(a.created_at, NOW()), COALESCE(a.updated_at, NOW())
				FROM public.attendances a
				LEFT JOIN public.accounts s ON s.id = a.student_id
				LEFT JOIN public.class_sessions cs ON cs.id = a.session_id
				LEFT JOIN public.classes c ON c.id = cs.class_id
				ORDER BY a.created_at ASC`,
			insertSQL: `INSERT INTO presensi.qr_attendances (
				id, session_id, student_id, student_nisn, student_name, class_name,
				timestamp, status, method, is_manual_edit, edited_by, notes, created_at, updated_at
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
			ON CONFLICT DO NOTHING`,
		},
	}

	readOnlyMode := *dryRun || *verifyOnly
	var stats []tableStat
	var hasMismatch bool

	for _, spec := range specs {
		st, err := copyTableRows(ctx, srcPool, dstPool, spec.srcTable, spec.dstTable, spec.selectSQL, spec.insertSQL, readOnlyMode)
		if err != nil {
			log.Fatalf("migrasi %s -> %s gagal: %v", spec.srcTable, spec.dstTable, err)
		}
		if *verifyOnly && st.Status == "DRY_RUN" {
			if st.TargetRows >= st.SourceRows {
				st.Status = "VERIFIED"
			} else {
				st.Status = "MISSING_ROWS"
				hasMismatch = true
			}
		} else if st.Status == "MISMATCH" {
			hasMismatch = true
		}
		stats = append(stats, st)
	}

	uploadSrc := filepath.Join(raporUploadRoot, "kurikulum")
	uploadDst := filepath.Join(kesiswaanUploadRoot, "kurikulum")
	upTotal, upCopied, err := copyDirectoryFiles(uploadSrc, uploadDst, readOnlyMode)
	if err != nil {
		log.Fatalf("gagal menyalin file upload (%s -> %s): %v", uploadSrc, uploadDst, err)
	}
	exTotal, exCopied, err := copyDirectoryFiles(raporExportDir, kesiswaanExportDir, readOnlyMode)
	if err != nil {
		log.Fatalf("gagal menyalin file export (%s -> %s): %v", raporExportDir, kesiswaanExportDir, err)
	}

	fmt.Println("=== RINGKASAN MIGRASI DATA RAPOR -> KESISWAAN ===")
	fmt.Printf("%-34s | %8s | %8s | %8s | %s\n", "TABEL TARGET", "RAPOR", "KESISW", "DISALIN", "STATUS")
	fmt.Println(strings.Repeat("-", 78))
	for _, st := range stats {
		fmt.Printf("%-34s | %8d | %8d | %8d | %s\n", st.Name, st.SourceRows, st.TargetRows, st.CopiedRows, st.Status)
	}
	fmt.Println(strings.Repeat("-", 78))
	fmt.Printf("Berkas Upload (%s -> %s): total=%d pending/copied=%d\n", uploadSrc, uploadDst, upTotal, upCopied)
	fmt.Printf("Berkas Export (%s -> %s): total=%d pending/copied=%d\n", raporExportDir, kesiswaanExportDir, exTotal, exCopied)

	if *verifyOnly && (upCopied > 0 || exCopied > 0) {
		hasMismatch = true
		fmt.Println("VERIFIKASI FILE GAGAL: masih ada berkas upload/export di Rapor yang belum tersalin ke Kesiswaan.")
	}
	if hasMismatch {
		os.Exit(2)
	}
}
