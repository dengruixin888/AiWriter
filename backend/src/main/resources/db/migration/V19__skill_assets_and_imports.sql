CREATE TABLE skill_asset (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    skill_id UUID NOT NULL REFERENCES skill_definition(id) ON DELETE CASCADE,
    skill_version_id UUID NOT NULL REFERENCES skill_version(id) ON DELETE CASCADE,
    relative_path VARCHAR(1000) NOT NULL,
    asset_type VARCHAR(32) NOT NULL,
    mime_type VARCHAR(180),
    byte_size BIGINT NOT NULL CHECK (byte_size >= 0),
    sha256 CHAR(64) NOT NULL,
    is_text BOOLEAN NOT NULL DEFAULT FALSE,
    storage_path VARCHAR(1600) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (skill_version_id, relative_path)
);

CREATE INDEX skill_asset_lookup_idx
    ON skill_asset(skill_id, skill_version_id, relative_path);

CREATE TABLE skill_import_session (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    original_filename VARCHAR(500) NOT NULL,
    staging_path VARCHAR(1600) NOT NULL,
    candidate_skill_name VARCHAR(100) NOT NULL,
    title VARCHAR(180) NOT NULL,
    description VARCHAR(500) NOT NULL,
    source_version VARCHAR(120),
    bundle_type VARCHAR(16) NOT NULL CHECK (bundle_type IN ('FLAT', 'BUNDLE')),
    root_instructions TEXT NOT NULL,
    manifest JSONB NOT NULL,
    created_by UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'PREVIEW'
        CHECK (status IN ('PREVIEW', 'CONFIRMED', 'CANCELLED', 'EXPIRED'))
);

CREATE INDEX skill_import_session_owner_idx
    ON skill_import_session(created_by, status, created_at DESC);
