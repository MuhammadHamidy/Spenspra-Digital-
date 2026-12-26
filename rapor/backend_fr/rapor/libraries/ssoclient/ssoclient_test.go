package ssoclient_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/rapor/rapor-be/rapor/libraries/ssoclient"
)

func TestResolveBarcode_Success(t *testing.T) {
	expectedPerson := &ssoclient.Person{
		ID:            "user-siswa-1",
		PersonType:    "SISWA",
		FullName:      "Andi Saputra",
		NISN:          "0081293812",
		ClassName:     "VII-D",
		BarcodeToken:  "PRAMBON-ABC123XYZ",
		BarcodeStatus: "ACTIVE",
		IsActive:      true,
	}

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			t.Errorf("expected POST, got %s", r.Method)
		}
		if r.URL.Path != "/api/barcode/resolve" {
			t.Errorf("expected /api/barcode/resolve, got %s", r.URL.Path)
		}

		var req map[string]string
		_ = json.NewDecoder(r.Body).Decode(&req)
		if req["barcode_token"] != "PRAMBON-ABC123XYZ" {
			t.Errorf("unexpected barcode_token: %s", req["barcode_token"])
		}

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"message": "Barcode valid",
			"data":    expectedPerson,
		})
	}))
	defer server.Close()

	client := ssoclient.NewWithConfig(server.URL, "")
	person, err := client.ResolveBarcode(context.Background(), "PRAMBON-ABC123XYZ")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if person == nil {
		t.Fatal("expected non-nil person")
	}
	if person.ID != expectedPerson.ID {
		t.Errorf("expected ID %s, got %s", expectedPerson.ID, person.ID)
	}
	if person.FullName != expectedPerson.FullName {
		t.Errorf("expected FullName %s, got %s", expectedPerson.FullName, person.FullName)
	}
	if person.BarcodeStatus != "ACTIVE" {
		t.Errorf("expected ACTIVE, got %s", person.BarcodeStatus)
	}
}

func TestResolveBarcode_RevokedOrInvalid(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusNotFound)
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"status":  false,
			"message": "barcode tidak valid atau sudah tidak aktif",
		})
	}))
	defer server.Close()

	client := ssoclient.NewWithConfig(server.URL, "")
	person, err := client.ResolveBarcode(context.Background(), "PRAMBON-REVOKED-TOKEN")
	if err == nil {
		t.Fatal("expected error for revoked token, got nil")
	}
	if person != nil {
		t.Errorf("expected nil person for revoked token, got %v", person)
	}
}

func TestResolveBarcode_EmptyToken(t *testing.T) {
	client := ssoclient.NewWithConfig("http://localhost:8080", "")
	_, err := client.ResolveBarcode(context.Background(), "")
	if err == nil {
		t.Fatal("expected error for empty token")
	}
}

func TestFetchAllPeopleAndClasses_ForwardsAuthHeader(t *testing.T) {
	var seenAuths []string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		seenAuths = append(seenAuths, r.Header.Get("Authorization"))
		w.Header().Set("Content-Type", "application/json")
		if r.URL.Path == "/api/master/people" {
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data":    []ssoclient.Person{{ID: "p-1", FullName: "Budi", PersonType: "GURU", IsActive: true}},
			})
			return
		}
		if r.URL.Path == "/api/school/classes" {
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data":    []ssoclient.SSOClass{{ID: "c-1", ClassCode: "VII-A"}},
			})
			return
		}
		w.WriteHeader(http.StatusNotFound)
	}))
	defer server.Close()

	client := ssoclient.NewWithConfig(server.URL, "")
	ctx := ssoclient.WithAuthHeader(context.Background(), "Bearer test-jwt-token")

	people, err := client.FetchAllPeople(ctx, "")
	if err != nil {
		t.Fatalf("FetchAllPeople failed: %v", err)
	}
	if len(people) != 1 || people[0].ID != "p-1" {
		t.Fatalf("unexpected people: %+v", people)
	}

	classes, err := client.FetchAllClasses(ctx)
	if err != nil {
		t.Fatalf("FetchAllClasses failed: %v", err)
	}
	if len(classes) != 1 || classes[0].ClassCode != "VII-A" {
		t.Fatalf("unexpected classes: %+v", classes)
	}

	if len(seenAuths) != 2 || seenAuths[0] != "Bearer test-jwt-token" || seenAuths[1] != "Bearer test-jwt-token" {
		t.Fatalf("expected Authorization header forwarded on both calls, got %+v", seenAuths)
	}
}

func TestFetchAllPeople_Non200IncludesResponseDetail(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = w.Write([]byte(`{"success":false,"message":"token expired"}`))
	}))
	defer server.Close()

	client := ssoclient.NewWithConfig(server.URL+"/", "")
	_, err := client.FetchAllPeople(context.Background(), "")
	if err == nil {
		t.Fatal("expected error for 401 response")
	}
	if !strings.Contains(err.Error(), "status 401") || !strings.Contains(err.Error(), "token expired") {
		t.Fatalf("expected status 401 and response detail in error, got: %v", err)
	}
}

func TestNewClient_DefaultsLocalSSOURLWhenLocalEnv(t *testing.T) {
	t.Setenv("SSO_API_URL", "")
	t.Setenv("APP_ENV", "local")

	// Pastikan New() memakai http://127.0.0.1:8080 (bukan http://sso-api:8080) saat APP_ENV=local
	client := ssoclient.New()
	_, err := client.FetchAllClasses(context.Background())
	if err != nil && strings.Contains(err.Error(), "sso-api:8080") {
		t.Fatalf("expected local default 127.0.0.1:8080 when APP_ENV=local, got error referencing sso-api: %v", err)
	}
}
