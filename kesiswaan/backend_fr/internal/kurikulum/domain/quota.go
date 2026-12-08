package domain

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

const (
	AIActionChatRingan     = "chat_ringan"
	AIActionGenerateBagian = "generate_bagian"
	AIActionIsiTemplate    = "isi_template"
	AIActionCekKonsistensi = "cek_konsistensi"
	AIActionAdminTemplate  = "deteksi_template"

	AIUsageStatusReserved = "reserved"
	AIUsageStatusOK       = "ok"
	AIUsageStatusFailed   = "gagal"
	AIUsageStatusFallback = "fallback"

	DefaultMonthlyPoints = 400
	DefaultDailyPoints   = 100
)

type AIUsageLog struct {
	ID          string    `json:"id" gorm:"column:id;primaryKey"`
	GuruID      string    `json:"guru_id" gorm:"column:guru_id"`
	SesiID      *string   `json:"sesi_id,omitempty" gorm:"column:sesi_id"`
	Aksi        string    `json:"aksi" gorm:"column:aksi"`
	Model       string    `json:"model" gorm:"column:model"`
	TokenMasuk  int       `json:"token_masuk" gorm:"column:token_masuk"`
	TokenKeluar int       `json:"token_keluar" gorm:"column:token_keluar"`
	Poin        int       `json:"poin" gorm:"column:poin"`
	Status      string    `json:"status" gorm:"column:status"`
	CreatedAt   time.Time `json:"created_at" gorm:"column:created_at"`
}

func (AIUsageLog) TableName() string { return "kurikulum.ai_usage_log" }

type AIQuotaOverride struct {
	ID            string     `json:"id" gorm:"column:id;primaryKey"`
	GuruID        *string    `json:"guru_id,omitempty" gorm:"column:guru_id"`
	MonthlyPoints int        `json:"monthly_points" gorm:"column:monthly_points"`
	DailyPoints   int        `json:"daily_points" gorm:"column:daily_points"`
	ExpiresAt     *time.Time `json:"expires_at,omitempty" gorm:"column:expires_at"`
	Reason        string     `json:"reason" gorm:"column:reason"`
	UpdatedBy     string     `json:"updated_by" gorm:"column:updated_by"`
	CreatedAt     time.Time  `json:"created_at" gorm:"column:created_at"`
	UpdatedAt     time.Time  `json:"updated_at" gorm:"column:updated_at"`
}

func (AIQuotaOverride) TableName() string { return "kurikulum.ai_quota_overrides" }

type TokenUsage struct {
	InputTokens  int `json:"input_tokens"`
	OutputTokens int `json:"output_tokens"`
	TotalTokens  int `json:"total_tokens"`
}

type AIQuotaBucket struct {
	UsedPoints      int       `json:"used_points"`
	LimitPoints     int       `json:"limit_points"`
	RemainingPoints int       `json:"remaining_points"`
	ResetAt         time.Time `json:"reset_at"`
}

type SaveQuotaOverrideRequest struct {
	GuruID        *string    `json:"guru_id"`
	MonthlyPoints int        `json:"monthly_points"`
	DailyPoints   int        `json:"daily_points"`
	ExpiresAt     *time.Time `json:"expires_at"`
	Reason        string     `json:"reason"`
}

type AIQuotaExceededError struct {
	Code             string    `json:"code"`
	Scope            string    `json:"scope"` // "daily" | "monthly"
	Message          string    `json:"message"`
	RequiredPoints   int       `json:"required_points"`
	RemainingDaily   int       `json:"remaining_daily"`
	RemainingMonthly int       `json:"remaining_monthly"`
	ResetAt          time.Time `json:"reset_at"`
}

func (e *AIQuotaExceededError) Error() string {
	return e.Message
}

type AIQuotaConfig struct {
	MonthlyPoints       int
	DailyPoints         int
	ActionWeights       map[string]int
	LegacyQuotaDetected bool
	LegacyDailyLimit    int
}

func envPositiveInt(key string, fallback int) int {
	if raw := strings.TrimSpace(os.Getenv(key)); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 {
			return n
		}
	}
	return fallback
}

func envNonNegativeInt(key string, fallback int) int {
	if raw := strings.TrimSpace(os.Getenv(key)); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n >= 0 {
			return n
		}
	}
	return fallback
}

// LoadAIQuotaConfigFromEnv memuat konfigurasi kuota berbobot & tetap kompatibel dengan AI_DAILY_QUOTA_PER_TEACHER lama.
func LoadAIQuotaConfigFromEnv() AIQuotaConfig {
	monthly := envPositiveInt("AI_MONTHLY_POINTS_PER_TEACHER", DefaultMonthlyPoints)
	daily := envPositiveInt("AI_DAILY_POINTS_PER_TEACHER", DefaultDailyPoints)

	legacyDetected := false
	legacyVal := 0
	if rawLegacy := strings.TrimSpace(os.Getenv("AI_DAILY_QUOTA_PER_TEACHER")); rawLegacy != "" {
		if n, err := strconv.Atoi(rawLegacy); err == nil && n > 0 {
			legacyDetected = true
			legacyVal = n
		}
	}

	weights := map[string]int{
		AIActionChatRingan:     envPositiveInt("AI_POINTS_CHAT_RINGAN", 1),
		AIActionGenerateBagian: envPositiveInt("AI_POINTS_GENERATE_BAGIAN", 3),
		AIActionIsiTemplate:    envPositiveInt("AI_POINTS_ISI_TEMPLATE", 8),
		AIActionCekKonsistensi: envPositiveInt("AI_POINTS_CEK_KONSISTENSI", 3),
		AIActionAdminTemplate:  envNonNegativeInt("AI_POINTS_DETEKSI_TEMPLATE", 0),
	}

	return AIQuotaConfig{
		MonthlyPoints:       monthly,
		DailyPoints:         daily,
		ActionWeights:       weights,
		LegacyQuotaDetected: legacyDetected,
		LegacyDailyLimit:    legacyVal,
	}
}

func (c AIQuotaConfig) PointsForAction(action string) int {
	key := strings.ToLower(strings.TrimSpace(action))
	if key == AIActionAdminTemplate {
		return 0
	}
	if w, ok := c.ActionWeights[key]; ok && w >= 0 {
		return w
	}
	return 1
}

func FormatQuotaExceededMessage(scope string, required, remDaily, remMonthly int, resetAt time.Time) string {
	wib := time.FixedZone("WIB", 7*3600)
	resetLabel := resetAt.In(wib).Format("02 Jan 2006 15:04 WIB")
	if scope == "daily" {
		return fmt.Sprintf(
			"Poin kuota AI harian Anda tidak mencukupi (butuh %d poin, sisa harian %d poin, sisa bulanan %d poin). Kuota harian akan direset pada %s. Anda tetap dapat menyunting dokumen secara manual.",
			required, remDaily, remMonthly, resetLabel,
		)
	}
	return fmt.Sprintf(
		"Poin kuota AI bulanan Anda sudah habis (butuh %d poin, sisa bulanan %d poin). Kuota bulanan akan direset pada %s. Anda tetap dapat menyunting manual atau menghubungi Admin/Wakakur untuk penyesuaian jatah.",
		required, remMonthly, resetLabel,
	)
}
