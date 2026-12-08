package gateway

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/parentwa/domain"
)

type FonnteGateway struct {
	endpoint string
	apiKey   string
	dryRun   bool
	client   *http.Client
}

func NewFonnteGateway() domain.WhatsAppGateway {
	endpoint := strings.TrimSpace(os.Getenv("WA_GATEWAY_URL"))
	if endpoint == "" {
		endpoint = "https://api.fonnte.com/send"
	}
	return &FonnteGateway{
		endpoint: endpoint,
		apiKey:   strings.TrimSpace(os.Getenv("WA_API_KEY")),
		dryRun:   strings.EqualFold(strings.TrimSpace(os.Getenv("WA_DRY_RUN")), "true"),
		client:   &http.Client{Timeout: 10 * time.Second},
	}
}

func (g *FonnteGateway) Send(ctx context.Context, phone, message string) (string, error) {
	if g.dryRun {
		return "DRY_RUN", nil
	}
	if g.apiKey == "" {
		return "FONNTE", errors.New("WA_API_KEY belum dikonfigurasi pada environment backend server")
	}

	payload := map[string]string{
		"target":      phone,
		"message":     message,
		"countryCode": "62",
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		return "FONNTE", err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, g.endpoint, bytes.NewReader(raw))
	if err != nil {
		return "FONNTE", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", g.apiKey)

	resp, err := g.client.Do(req)
	if err != nil {
		return "FONNTE", fmt.Errorf("gagal terhubung ke gateway WA: %w", err)
	}
	defer resp.Body.Close()

	bodyBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 2048))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "FONNTE", fmt.Errorf("gateway WA mengembalikan HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(bodyBytes)))
	}

	return "FONNTE", nil
}
