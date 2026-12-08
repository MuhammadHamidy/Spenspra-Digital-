-- ==============================================================================
-- Migration: 20261209000003_create_ai_sessions.down.sql
-- Description: Rollback tabel sesi percakapan konsultatif AI.
-- ==============================================================================

DROP TABLE IF EXISTS kurikulum.ai_sessions;
