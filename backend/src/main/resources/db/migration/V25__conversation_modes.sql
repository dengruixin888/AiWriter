ALTER TABLE conversation_session
    ADD COLUMN IF NOT EXISTS mode VARCHAR(8);

ALTER TABLE conversation_session
    DROP CONSTRAINT IF EXISTS conversation_session_mode_check;

ALTER TABLE conversation_session
    ADD CONSTRAINT conversation_session_mode_check
    CHECK (mode IS NULL OR mode IN ('CHAT', 'AGENT'));

CREATE INDEX IF NOT EXISTS conversation_session_mode_idx
    ON conversation_session(project_id, mode, updated_at DESC);
