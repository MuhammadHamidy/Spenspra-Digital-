package bk

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"io"
	"os"
	"strings"
)

const encPrefixV1 = "enc:v1:"

// FieldCipher performs application-level authenticated encryption (AES-256-GCM)
// for sensitive BK fields while remaining backward compatible with legacy plaintext rows.
type FieldCipher struct {
	primary  []byte
	previous []byte
}

func parseEncryptionKey(raw string) []byte {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return nil
	}
	// Accept 64-char hex (32 bytes)
	if len(trimmed) == 64 {
		if decoded, err := hex.DecodeString(trimmed); err == nil && len(decoded) == 32 {
			return decoded
		}
	}
	// Accept base64-encoded 32-byte key
	if decoded, err := base64.StdEncoding.DecodeString(trimmed); err == nil && len(decoded) == 32 {
		return decoded
	}
	// Fall back to SHA-256 key derivation for passphrase inputs
	sum := sha256.Sum256([]byte(trimmed))
	key := make([]byte, 32)
	copy(key, sum[:])
	return key
}

// NewFieldCipher builds a FieldCipher from primary and optional previous keys (for key rotation).
func NewFieldCipher(primaryRaw, previousRaw string) *FieldCipher {
	return &FieldCipher{
		primary:  parseEncryptionKey(primaryRaw),
		previous: parseEncryptionKey(previousRaw),
	}
}

// NewFieldCipherFromEnv builds a FieldCipher from BK_ENCRYPTION_KEY and BK_ENCRYPTION_KEY_PREV.
func NewFieldCipherFromEnv() *FieldCipher {
	return NewFieldCipher(os.Getenv("BK_ENCRYPTION_KEY"), os.Getenv("BK_ENCRYPTION_KEY_PREV"))
}

func (fc *FieldCipher) Enabled() bool {
	return fc != nil && len(fc.primary) == 32
}

func (fc *FieldCipher) Encrypt(plaintext string) (string, error) {
	if plaintext == "" || !fc.Enabled() {
		return plaintext, nil
	}
	if strings.HasPrefix(plaintext, encPrefixV1) {
		return plaintext, nil
	}

	block, err := aes.NewCipher(fc.primary)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return "", err
	}
	sealed := gcm.Seal(nonce, nonce, []byte(plaintext), nil)
	return encPrefixV1 + base64.StdEncoding.EncodeToString(sealed), nil
}

func (fc *FieldCipher) decryptWithKey(key []byte, rawPayload []byte) (string, error) {
	if len(key) != 32 {
		return "", errors.New("kunci dekripsi tidak tersedia")
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	ns := gcm.NonceSize()
	if len(rawPayload) < ns {
		return "", errors.New("payload terenkripsi tidak valid")
	}
	nonce, ct := rawPayload[:ns], rawPayload[ns:]
	plain, err := gcm.Open(nil, nonce, ct, nil)
	if err != nil {
		return "", err
	}
	return string(plain), nil
}

func (fc *FieldCipher) Decrypt(stored string) (string, error) {
	if stored == "" || !strings.HasPrefix(stored, encPrefixV1) {
		return stored, nil
	}
	encoded := strings.TrimPrefix(stored, encPrefixV1)
	rawPayload, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return "", err
	}
	if fc != nil && len(fc.primary) == 32 {
		if plain, err := fc.decryptWithKey(fc.primary, rawPayload); err == nil {
			return plain, nil
		}
	}
	if fc != nil && len(fc.previous) == 32 {
		if plain, err := fc.decryptWithKey(fc.previous, rawPayload); err == nil {
			return plain, nil
		}
	}
	return "", errors.New("gagal mendekripsi data sensitif BK: kunci tidak cocok atau data rusak")
}
