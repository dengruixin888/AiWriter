ALTER TABLE conversation_message
    ADD COLUMN client_message_id VARCHAR(160);

CREATE UNIQUE INDEX conversation_message_client_id_idx
    ON conversation_message(session_id, client_message_id)
    WHERE client_message_id IS NOT NULL;
