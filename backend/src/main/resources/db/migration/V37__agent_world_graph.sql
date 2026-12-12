CREATE TABLE IF NOT EXISTS world_entity (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    entity_type VARCHAR(32) NOT NULL CHECK (entity_type IN ('CHARACTER','LOCATION','FACTION','ITEM','ABILITY','EVENT','OTHER')),
    canonical_name VARCHAR(240) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status VARCHAR(16) NOT NULL DEFAULT 'PROPOSED' CHECK (status IN ('PROPOSED','CONFIRMED','REJECTED','STALE')),
    confidence NUMERIC(5, 4) NOT NULL DEFAULT 0.5500 CHECK (confidence >= 0 AND confidence <= 1),
    source_path VARCHAR(512) NOT NULL,
    source_revision BIGINT NOT NULL,
    source_hash CHAR(64) NOT NULL,
    source_line INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (project_id, source_path, source_revision, canonical_name)
);
CREATE INDEX IF NOT EXISTS world_entity_lookup_idx ON world_entity(project_id, status, entity_type, canonical_name);
CREATE INDEX IF NOT EXISTS world_entity_text_idx
    ON world_entity USING gin(to_tsvector('simple', canonical_name || ' ' || description));

CREATE TABLE IF NOT EXISTS world_fact (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    fact_type VARCHAR(24) NOT NULL CHECK (fact_type IN ('FACT','RELATIONSHIP','TIMELINE')),
    subject_name VARCHAR(240) NOT NULL,
    predicate VARCHAR(240) NOT NULL,
    object_value VARCHAR(2000) NOT NULL,
    temporal_scope VARCHAR(240),
    evidence TEXT NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'PROPOSED' CHECK (status IN ('PROPOSED','CONFIRMED','REJECTED','STALE')),
    confidence NUMERIC(5, 4) NOT NULL DEFAULT 0.5500 CHECK (confidence >= 0 AND confidence <= 1),
    source_path VARCHAR(512) NOT NULL,
    source_revision BIGINT NOT NULL,
    source_hash CHAR(64) NOT NULL,
    source_line INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (project_id, source_path, source_revision, source_line)
);
CREATE INDEX IF NOT EXISTS world_fact_lookup_idx ON world_fact(project_id, status, fact_type, subject_name);
CREATE INDEX IF NOT EXISTS world_fact_text_idx
    ON world_fact USING gin(to_tsvector('simple', subject_name || ' ' || predicate || ' ' || object_value || ' ' || coalesce(temporal_scope, '') || ' ' || evidence));
