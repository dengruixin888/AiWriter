ALTER TABLE backup_manifest
    ADD COLUMN IF NOT EXISTS payload_ciphertext TEXT;
