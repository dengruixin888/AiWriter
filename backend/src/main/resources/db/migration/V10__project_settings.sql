ALTER TABLE novel_project
    ADD COLUMN IF NOT EXISTS target_platform VARCHAR(120);
