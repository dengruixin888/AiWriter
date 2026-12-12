CREATE TABLE prompt_definition (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    prompt_key VARCHAR(100) NOT NULL UNIQUE,
    title VARCHAR(180) NOT NULL,
    description VARCHAR(500) NOT NULL,
    builtin BOOLEAN NOT NULL DEFAULT TRUE,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX prompt_definition_enabled_archive_idx
    ON prompt_definition(enabled, archived_at, updated_at DESC);

CREATE TABLE prompt_version (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    prompt_id UUID NOT NULL REFERENCES prompt_definition(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (prompt_id, version)
);

CREATE INDEX prompt_version_prompt_idx ON prompt_version(prompt_id, version DESC);

CREATE TABLE project_prompt (
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    prompt_id UUID NOT NULL REFERENCES prompt_definition(id) ON DELETE CASCADE,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (project_id, prompt_id)
);

INSERT INTO prompt_definition(prompt_key, title, description, builtin, enabled)
VALUES
    ('prompt_opening_review', '开篇质量复盘', '检查开篇承诺、冲突入口、人物目标和读者继续阅读的动力。', TRUE, FALSE),
    ('prompt_scene_polish', '场景表达润色', '在保留事件因果的前提下优化场景节奏、动作和感官表达。', TRUE, FALSE),
    ('prompt_consistency_check', '设定一致性核对', '围绕人物、时间、地点、能力和物品状态发现前后矛盾。', TRUE, FALSE)
ON CONFLICT (prompt_key) DO NOTHING;

INSERT INTO prompt_version(prompt_id, version, content)
SELECT id, 1, CASE prompt_key
    WHEN 'prompt_opening_review' THEN '请从读者首次进入故事的视角检查开篇：明确主角当前处境、异常或目标，指出承诺是否具体，冲突是否尽早发生，并给出不改写正文的最小改进建议。'
    WHEN 'prompt_scene_polish' THEN '请在不改变事件顺序、人物意图和事实信息的前提下润色场景。优先处理动作因果、空间关系、句式节奏和感官细节；列出关键改动理由，并保留原文可核对。'
    WHEN 'prompt_consistency_check' THEN '请核对人物目标与行动、已知信息来源、时间地点、能力资源、伤势、关系和物品状态。对每个问题引用依据，区分明确矛盾与风格偏好，提出最小修复建议。'
END
FROM prompt_definition
WHERE prompt_key IN ('prompt_opening_review', 'prompt_scene_polish', 'prompt_consistency_check')
  AND NOT EXISTS (SELECT 1 FROM prompt_version v WHERE v.prompt_id = prompt_definition.id);
