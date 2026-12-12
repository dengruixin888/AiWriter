ALTER TABLE skill_definition
    ADD COLUMN plaza_download_count BIGINT NOT NULL DEFAULT 0
        CHECK (plaza_download_count >= 0);

CREATE TABLE user_skill_install (
    user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    skill_id UUID NOT NULL REFERENCES skill_definition(id) ON DELETE CASCADE,
    installed_version INTEGER NOT NULL CHECK (installed_version > 0),
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    installed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, skill_id)
);

CREATE INDEX user_skill_install_skill_idx
    ON user_skill_install(skill_id, user_id);
