package usecase

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"math"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/redis/go-redis/v9"
	"github.com/sso/sso-be/sso/module/auth/domain"
)

const (
	loginQueueWaitingKey       = "sso:loginq:waiting"
	loginQueueHeartbeatKey     = "sso:loginq:hb"
	loginQueueActiveKey        = "sso:loginq:active"
	loginQueueKeyTTL           = 10 * time.Minute
	loginQueueMaxActive        = int64(24)
	loginQueueActiveLeaseSec   = int64(25)
	loginQueueStaleWaitSec     = int64(15)
	loginQueueThroughputPerSec = 12.0
)

type waitingTicketEntry struct {
	ticketID string
	seq      int64
	hbSec    int64
}

type inMemoryLoginQueue struct {
	mu      sync.Mutex
	seq     int64
	active  map[string]int64
	waiting map[string]waitingTicketEntry
}

func newInMemoryLoginQueue() *inMemoryLoginQueue {
	return &inMemoryLoginQueue{
		active:  make(map[string]int64),
		waiting: make(map[string]waitingTicketEntry),
	}
}

func generateQueueTicketID() string {
	b := make([]byte, 12)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func normalizeQueueTicketID(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if len(trimmed) < 8 || len(trimmed) > 64 {
		return generateQueueTicketID()
	}
	for i := 0; i < len(trimmed); i++ {
		c := trimmed[i]
		if !((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '-' || c == '_') {
			return generateQueueTicketID()
		}
	}
	return trimmed
}

func estimateWaitSeconds(position int64) int64 {
	if position <= 0 {
		return 0
	}
	est := int64(math.Ceil(float64(position) / loginQueueThroughputPerSec))
	if est < 2 {
		return 2
	}
	return est
}

func (q *inMemoryLoginQueue) enterOrCheck(ticketID string) *domain.LoginQueueStatus {
	q.mu.Lock()
	defer q.mu.Unlock()

	nowSec := time.Now().Unix()

	for id, exp := range q.active {
		if exp <= nowSec {
			delete(q.active, id)
		}
	}
	for id, entry := range q.waiting {
		if entry.hbSec <= nowSec-loginQueueStaleWaitSec {
			delete(q.waiting, id)
		}
	}

	if _, isActive := q.active[ticketID]; isActive {
		q.active[ticketID] = nowSec + loginQueueActiveLeaseSec
		return &domain.LoginQueueStatus{
			Status:           "ready",
			TicketID:         ticketID,
			Position:         0,
			QueueLength:      int64(len(q.waiting)),
			ActiveSlots:      int64(len(q.active)),
			MaxActiveSlots:   loginQueueMaxActive,
			EstimatedWaitSec: 0,
			PollAfterMs:      0,
		}
	}

	if entry, exists := q.waiting[ticketID]; exists {
		entry.hbSec = nowSec
		q.waiting[ticketID] = entry
	} else {
		q.seq++
		q.waiting[ticketID] = waitingTicketEntry{
			ticketID: ticketID,
			seq:      q.seq,
			hbSec:    nowSec,
		}
	}

	ordered := make([]waitingTicketEntry, 0, len(q.waiting))
	for _, entry := range q.waiting {
		ordered = append(ordered, entry)
	}
	sort.Slice(ordered, func(i, j int) bool {
		return ordered[i].seq < ordered[j].seq
	})

	rank := int64(0)
	for i, entry := range ordered {
		if entry.ticketID == ticketID {
			rank = int64(i)
			break
		}
	}

	activeCount := int64(len(q.active))
	queueLen := int64(len(q.waiting))
	available := loginQueueMaxActive - activeCount
	if available > 0 && rank < available {
		delete(q.waiting, ticketID)
		q.active[ticketID] = nowSec + loginQueueActiveLeaseSec
		if queueLen > 0 {
			queueLen--
		}
		return &domain.LoginQueueStatus{
			Status:           "ready",
			TicketID:         ticketID,
			Position:         0,
			QueueLength:      queueLen,
			ActiveSlots:      activeCount + 1,
			MaxActiveSlots:   loginQueueMaxActive,
			EstimatedWaitSec: 0,
			PollAfterMs:      0,
		}
	}

	pos := rank + 1
	return &domain.LoginQueueStatus{
		Status:           "waiting",
		TicketID:         ticketID,
		Position:         pos,
		QueueLength:      queueLen,
		ActiveSlots:      activeCount,
		MaxActiveSlots:   loginQueueMaxActive,
		EstimatedWaitSec: estimateWaitSeconds(pos),
		PollAfterMs:      2000,
	}
}

func (q *inMemoryLoginQueue) release(ticketID string) {
	if ticketID == "" {
		return
	}
	q.mu.Lock()
	delete(q.active, ticketID)
	delete(q.waiting, ticketID)
	q.mu.Unlock()
}

func (u *useCase) EnterLoginQueue(ctx context.Context, existingTicket string) (*domain.LoginQueueStatus, error) {
	return u.enterOrCheckQueue(ctx, normalizeQueueTicketID(existingTicket))
}

func (u *useCase) CheckLoginQueue(ctx context.Context, ticketID string) (*domain.LoginQueueStatus, error) {
	return u.enterOrCheckQueue(ctx, normalizeQueueTicketID(ticketID))
}

func (u *useCase) ReleaseLoginQueueTicket(ctx context.Context, ticketID string) {
	id := strings.TrimSpace(ticketID)
	if id == "" {
		return
	}
	if u.memQueue != nil {
		u.memQueue.release(id)
	}
	if u.cache != nil {
		_ = u.cache.ZRem(ctx, loginQueueActiveKey, id).Err()
		_ = u.cache.ZRem(ctx, loginQueueWaitingKey, id).Err()
		_ = u.cache.ZRem(ctx, loginQueueHeartbeatKey, id).Err()
	}
}

func (u *useCase) enterOrCheckQueue(ctx context.Context, ticketID string) (*domain.LoginQueueStatus, error) {
	if u.cache == nil {
		if u.memQueue == nil {
			u.memQueue = newInMemoryLoginQueue()
		}
		return u.memQueue.enterOrCheck(ticketID), nil
	}

	now := time.Now()
	nowSec := now.Unix()
	nowMs := now.UnixMilli()

	// 1. Bersihkan slot aktif yang masa sewa (lease)-nya sudah lewat.
	if err := u.cache.ZRemRangeByScore(ctx, loginQueueActiveKey, "-inf", strconv.FormatInt(nowSec, 10)).Err(); err != nil {
		return u.fallbackQueue(ticketID), nil
	}

	// 2. Bersihkan tiket antrean yang sudah tidak polling / tutup tab (>15 detik).
	staleIDs, err := u.cache.ZRangeByScore(ctx, loginQueueHeartbeatKey, &redis.ZRangeBy{
		Min: "-inf",
		Max: strconv.FormatInt(nowSec-loginQueueStaleWaitSec, 10),
	}).Result()
	if err == nil && len(staleIDs) > 0 {
		members := make([]interface{}, len(staleIDs))
		for i, id := range staleIDs {
			members[i] = id
		}
		_ = u.cache.ZRem(ctx, loginQueueWaitingKey, members...).Err()
		_ = u.cache.ZRem(ctx, loginQueueHeartbeatKey, members...).Err()
	}

	// 3. Jika tiket sudah mendapat slot aktif, perpanjang lease dan langsung izinkan login.
	_, scoreErr := u.cache.ZScore(ctx, loginQueueActiveKey, ticketID).Result()
	if scoreErr == nil {
		_ = u.cache.ZAdd(ctx, loginQueueActiveKey, redis.Z{
			Score:  float64(nowSec + loginQueueActiveLeaseSec),
			Member: ticketID,
		}).Err()
		_ = u.cache.Expire(ctx, loginQueueActiveKey, loginQueueKeyTTL).Err()
		activeCount, _ := u.cache.ZCard(ctx, loginQueueActiveKey).Result()
		queueLen, _ := u.cache.ZCard(ctx, loginQueueWaitingKey).Result()
		return &domain.LoginQueueStatus{
			Status:           "ready",
			TicketID:         ticketID,
			Position:         0,
			QueueLength:      queueLen,
			ActiveSlots:      activeCount,
			MaxActiveSlots:   loginQueueMaxActive,
			EstimatedWaitSec: 0,
			PollAfterMs:      0,
		}, nil
	} else if scoreErr != redis.Nil {
		return u.fallbackQueue(ticketID), nil
	}

	// 4. Daftarkan ke antrean tunggu (ZAddNX agar urutan FIFO awal tidak tertimpa) dan catat heartbeat.
	if err := u.cache.ZAddNX(ctx, loginQueueWaitingKey, redis.Z{
		Score:  float64(nowMs),
		Member: ticketID,
	}).Err(); err != nil {
		return u.fallbackQueue(ticketID), nil
	}
	if err := u.cache.ZAdd(ctx, loginQueueHeartbeatKey, redis.Z{
		Score:  float64(nowSec),
		Member: ticketID,
	}).Err(); err != nil {
		return u.fallbackQueue(ticketID), nil
	}
	_ = u.cache.Expire(ctx, loginQueueWaitingKey, loginQueueKeyTTL).Err()
	_ = u.cache.Expire(ctx, loginQueueHeartbeatKey, loginQueueKeyTTL).Err()

	// 5. Hitung slot aktif dan posisi FIFO saat ini.
	activeCount, err := u.cache.ZCard(ctx, loginQueueActiveKey).Result()
	if err != nil {
		return u.fallbackQueue(ticketID), nil
	}
	queueLen, err := u.cache.ZCard(ctx, loginQueueWaitingKey).Result()
	if err != nil {
		return u.fallbackQueue(ticketID), nil
	}
	rank, err := u.cache.ZRank(ctx, loginQueueWaitingKey, ticketID).Result()
	if err != nil {
		return u.fallbackQueue(ticketID), nil
	}

	available := loginQueueMaxActive - activeCount
	if available > 0 && rank < available {
		_ = u.cache.ZRem(ctx, loginQueueWaitingKey, ticketID).Err()
		_ = u.cache.ZRem(ctx, loginQueueHeartbeatKey, ticketID).Err()
		_ = u.cache.ZAdd(ctx, loginQueueActiveKey, redis.Z{
			Score:  float64(nowSec + loginQueueActiveLeaseSec),
			Member: ticketID,
		}).Err()
		_ = u.cache.Expire(ctx, loginQueueActiveKey, loginQueueKeyTTL).Err()

		if queueLen > 0 {
			queueLen--
		}
		return &domain.LoginQueueStatus{
			Status:           "ready",
			TicketID:         ticketID,
			Position:         0,
			QueueLength:      queueLen,
			ActiveSlots:      activeCount + 1,
			MaxActiveSlots:   loginQueueMaxActive,
			EstimatedWaitSec: 0,
			PollAfterMs:      0,
		}, nil
	}

	pos := rank + 1
	return &domain.LoginQueueStatus{
		Status:           "waiting",
		TicketID:         ticketID,
		Position:         pos,
		QueueLength:      queueLen,
		ActiveSlots:      activeCount,
		MaxActiveSlots:   loginQueueMaxActive,
		EstimatedWaitSec: estimateWaitSeconds(pos),
		PollAfterMs:      2000,
	}, nil
}

func (u *useCase) fallbackQueue(ticketID string) *domain.LoginQueueStatus {
	if u.memQueue != nil {
		return u.memQueue.enterOrCheck(ticketID)
	}
	// Fail-open jika Redis sementara bermasalah agar siswa tidak pernah terkunci.
	return &domain.LoginQueueStatus{
		Status:           "ready",
		TicketID:         ticketID,
		Position:         0,
		QueueLength:      0,
		ActiveSlots:      1,
		MaxActiveSlots:   loginQueueMaxActive,
		EstimatedWaitSec: 0,
		PollAfterMs:      0,
	}
}
