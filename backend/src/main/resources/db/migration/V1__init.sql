CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE app_user (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(320) NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    display_name VARCHAR(120) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE refresh_token (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX refresh_token_user_idx ON refresh_token(user_id);

CREATE TABLE workspace (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(160) NOT NULL,
    created_by UUID NOT NULL REFERENCES app_user(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE workspace_member (
    workspace_id UUID NOT NULL REFERENCES workspace(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    role VARCHAR(16) NOT NULL CHECK (role IN ('OWNER', 'EDITOR', 'VIEWER')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, user_id)
);

CREATE TABLE novel_project (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES workspace(id) ON DELETE CASCADE,
    title VARCHAR(240) NOT NULL,
    genre VARCHAR(120),
    pov VARCHAR(80),
    style_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
    deleted_at TIMESTAMPTZ,
    created_by UUID NOT NULL REFERENCES app_user(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX novel_project_workspace_idx ON novel_project(workspace_id) WHERE deleted_at IS NULL;

CREATE TABLE novel_project_member (
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    role VARCHAR(16) NOT NULL CHECK (role IN ('OWNER', 'EDITOR', 'VIEWER')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (project_id, user_id)
);

CREATE TABLE project_change_log (
    id BIGSERIAL PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    change_type VARCHAR(60) NOT NULL,
    entity_id UUID,
    revision BIGINT,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    actor_id UUID REFERENCES app_user(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX project_change_log_cursor_idx ON project_change_log(project_id, id);

CREATE TABLE audit_log (
    id BIGSERIAL PRIMARY KEY,
    workspace_id UUID REFERENCES workspace(id) ON DELETE SET NULL,
    project_id UUID REFERENCES novel_project(id) ON DELETE SET NULL,
    actor_id UUID REFERENCES app_user(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    resource_id UUID,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE novel_file_node (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    parent_id UUID REFERENCES novel_file_node(id) ON DELETE CASCADE,
    path VARCHAR(512) NOT NULL,
    name VARCHAR(180) NOT NULL,
    node_type VARCHAR(16) NOT NULL CHECK (node_type IN ('DIRECTORY', 'FILE')),
    content TEXT,
    summary VARCHAR(500),
    word_count INTEGER NOT NULL DEFAULT 0,
    revision BIGINT NOT NULL DEFAULT 1,
    deleted_at TIMESTAMPTZ,
    created_by UUID NOT NULL REFERENCES app_user(id),
    updated_by UUID NOT NULL REFERENCES app_user(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (project_id, path)
);
CREATE INDEX novel_file_node_tree_idx ON novel_file_node(project_id, parent_id) WHERE deleted_at IS NULL;
CREATE INDEX novel_file_node_search_idx ON novel_file_node USING gin(to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(content, ''))) WHERE deleted_at IS NULL AND node_type = 'FILE';

CREATE TABLE novel_file_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    file_id UUID NOT NULL REFERENCES novel_file_node(id) ON DELETE CASCADE,
    operation VARCHAR(16) NOT NULL CHECK (operation IN ('CREATE', 'OVERWRITE', 'PATCH', 'DELETE', 'RESTORE')),
    revision_before BIGINT NOT NULL,
    revision_after BIGINT NOT NULL,
    content_before TEXT,
    content_after TEXT,
    search_block TEXT,
    replace_block TEXT,
    diff_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
    actor_id UUID NOT NULL REFERENCES app_user(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX novel_file_history_file_idx ON novel_file_history(file_id, created_at DESC);

CREATE TABLE conversation_session (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    title VARCHAR(240) NOT NULL DEFAULT '新会话',
    created_by UUID NOT NULL REFERENCES app_user(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE conversation_message (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES conversation_session(id) ON DELETE CASCADE,
    role VARCHAR(16) NOT NULL CHECK (role IN ('USER', 'ASSISTANT', 'TOOL')),
    content TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX conversation_message_session_idx ON conversation_message(session_id, created_at);

CREATE TABLE skill_definition (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    skill_name VARCHAR(100) NOT NULL UNIQUE,
    title VARCHAR(180) NOT NULL,
    description VARCHAR(500) NOT NULL,
    builtin BOOLEAN NOT NULL DEFAULT TRUE,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE skill_version (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    skill_id UUID NOT NULL REFERENCES skill_definition(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    instructions TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (skill_id, version)
);
CREATE TABLE project_skill (
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    skill_id UUID NOT NULL REFERENCES skill_definition(id) ON DELETE CASCADE,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (project_id, skill_id)
);

CREATE TABLE llm_provider (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    base_url VARCHAR(500) NOT NULL,
    api_key_ciphertext TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, name)
);
CREATE TABLE llm_model (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID NOT NULL REFERENCES llm_provider(id) ON DELETE CASCADE,
    model_name VARCHAR(180) NOT NULL,
    context_window INTEGER NOT NULL DEFAULT 128000,
    supports_tools BOOLEAN NOT NULL DEFAULT TRUE,
    supports_streaming BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (provider_id, model_name)
);
CREATE TABLE project_model_binding (
    project_id UUID PRIMARY KEY REFERENCES novel_project(id) ON DELETE CASCADE,
    model_id UUID NOT NULL REFERENCES llm_model(id),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE llm_usage_record (
    id BIGSERIAL PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    model_id UUID REFERENCES llm_model(id) ON DELETE SET NULL,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ai_task (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    session_id UUID REFERENCES conversation_session(id) ON DELETE SET NULL,
    task_type VARCHAR(24) NOT NULL CHECK (task_type IN ('CHAT', 'AGENT')),
    status VARCHAR(24) NOT NULL CHECK (status IN ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED', 'INTERRUPTED')),
    request JSONB NOT NULL,
    result TEXT,
    error_code VARCHAR(100),
    created_by UUID NOT NULL REFERENCES app_user(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ai_task_project_idx ON ai_task(project_id, created_at DESC);
CREATE TABLE ai_task_event (
    task_id UUID NOT NULL REFERENCES ai_task(id) ON DELETE CASCADE,
    sequence BIGINT NOT NULL,
    event_type VARCHAR(60) NOT NULL,
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (task_id, sequence)
);

INSERT INTO skill_definition(skill_name, title, description) VALUES
('skill_fight_scene', '打斗场面设计', '拆解目标、空间、招式、节奏和代价，增强动作可读性。'),
('skill_golden_three_chapters', '黄金三章', '设计开篇承诺、核心冲突、阶段目标和追读动力。'),
('skill_check_ooc', 'OOC 与吃书检查', '核对人物言行、设定约束、时间线和已建立事实。'),
('skill_hook_design', '章末钩子设计', '用新信息、选择压力或局势变化形成自然断章点。');

INSERT INTO skill_version(skill_id, version, instructions)
SELECT id, 1, CASE skill_name
    WHEN 'skill_fight_scene' THEN '# 打斗场面设计\n\n先明确双方目标、场地限制、胜负代价和本场变化。动作按“意图—动作—反馈”组织；每个回合改变位置、资源或判断。招式名称服务于画面，不替代因果。交替使用短句推进冲击、长句交代空间。避免连续堆砌招式；让受伤、喘息、地形和旁观者反馈持续影响选择。结束时兑现胜负并留下情绪或剧情后果。'
    WHEN 'skill_golden_three_chapters' THEN '# 黄金三章\n\n第一章建立主角处境与不可忽略的异常，尽早呈现故事承诺。第二章让主角采取主动行动，并展示能力、代价或关系张力。第三章完成一次阶段性兑现，同时打开更大的目标。每章至少推动人物、冲突或信息中的两项；避免用设定说明替代事件。'
    WHEN 'skill_check_ooc' THEN '# OOC 与设定一致性检查\n\n逐项核对：人物目标与当前行动是否一致；已知信息是否真实获得；能力、资源、伤势是否连续；世界规则是否被遵守；关系变化是否有事件支撑；时间、地点和物品是否衔接。对每个问题引用原句，区分明确矛盾与风格偏好，提出最小修复建议，不擅自改写未授权正文。'
    ELSE '# 章末钩子设计\n\n先确认本章已完成的情绪落点，再选择与主线相关的新信息、迫近的选择、关系变化或局势逆转。钩子应由本章因果自然产生，具体且可兑现，不靠无来源的危险或截断半句话。给出三种强度不同的候选，并说明下一章首段如何承接。'
END
FROM skill_definition;
