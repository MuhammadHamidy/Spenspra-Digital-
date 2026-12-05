package usecase

import (
	"context"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestVirtualLoginQueue_FIFOWaitingAndPromotion(t *testing.T) {
	ctx := context.Background()
	uc := NewUseCase(nil, "test-secret", nil, nil)

	activeTickets := make([]string, 0, loginQueueMaxActive)
	for i := int64(0); i < loginQueueMaxActive; i++ {
		st, err := uc.EnterLoginQueue(ctx, "")
		require.NoError(t, err)
		require.Equal(t, "ready", st.Status)
		require.Equal(t, int64(0), st.Position)
		require.NotEmpty(t, st.TicketID)
		activeTickets = append(activeTickets, st.TicketID)
	}

	// Slot penuh: tiket 9, 10, 11 harus masuk waiting room secara FIFO
	w1, err := uc.EnterLoginQueue(ctx, "")
	require.NoError(t, err)
	require.Equal(t, "waiting", w1.Status)
	require.Equal(t, int64(1), w1.Position)
	require.GreaterOrEqual(t, w1.EstimatedWaitSec, int64(2))

	w2, err := uc.EnterLoginQueue(ctx, "")
	require.NoError(t, err)
	require.Equal(t, "waiting", w2.Status)
	require.Equal(t, int64(2), w2.Position)

	w3, err := uc.EnterLoginQueue(ctx, "")
	require.NoError(t, err)
	require.Equal(t, "waiting", w3.Status)
	require.Equal(t, int64(3), w3.Position)

	// Lepas 1 tiket aktif -> w1 langsung dipromosikan ke ready saat check status
	uc.ReleaseLoginQueueTicket(ctx, activeTickets[0])

	w1Check, err := uc.CheckLoginQueue(ctx, w1.TicketID)
	require.NoError(t, err)
	require.Equal(t, "ready", w1Check.Status)
	require.Equal(t, int64(0), w1Check.Position)

	// w2 maju ke posisi 1
	w2Check, err := uc.CheckLoginQueue(ctx, w2.TicketID)
	require.NoError(t, err)
	require.Equal(t, "waiting", w2Check.Status)
	require.Equal(t, int64(1), w2Check.Position)

	// Melepas tiket yang masih menunggu menghapusnya dari antrean sehingga w3 maju ke posisi 1
	uc.ReleaseLoginQueueTicket(ctx, w2.TicketID)
	w3Check, err := uc.CheckLoginQueue(ctx, w3.TicketID)
	require.NoError(t, err)
	require.Equal(t, "waiting", w3Check.Status)
	require.Equal(t, int64(1), w3Check.Position)
}
