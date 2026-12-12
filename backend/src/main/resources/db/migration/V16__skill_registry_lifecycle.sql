ALTER TABLE skill_definition
    ADD COLUMN archived_at TIMESTAMPTZ,
    ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX skill_definition_enabled_archive_idx
    ON skill_definition(enabled, archived_at, updated_at DESC);
