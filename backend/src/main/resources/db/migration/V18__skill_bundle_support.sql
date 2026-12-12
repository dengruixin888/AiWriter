ALTER TABLE skill_definition
    ADD COLUMN bundle_type VARCHAR(16) NOT NULL DEFAULT 'FLAT'
        CHECK (bundle_type IN ('FLAT', 'BUNDLE')),
    ADD COLUMN source_path VARCHAR(1000),
    ADD COLUMN module_count INTEGER NOT NULL DEFAULT 0 CHECK (module_count >= 0),
    ADD COLUMN resource_count INTEGER NOT NULL DEFAULT 0 CHECK (resource_count >= 0);

CREATE TABLE skill_module (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    skill_id UUID NOT NULL REFERENCES skill_definition(id) ON DELETE CASCADE,
    module_path VARCHAR(500) NOT NULL,
    title VARCHAR(180) NOT NULL,
    instruction_chars INTEGER NOT NULL DEFAULT 0 CHECK (instruction_chars >= 0),
    resource_count INTEGER NOT NULL DEFAULT 0 CHECK (resource_count >= 0),
    sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (skill_id, module_path)
);

CREATE INDEX skill_module_skill_order_idx
    ON skill_module(skill_id, sort_order, module_path);
