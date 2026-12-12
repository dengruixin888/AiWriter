# Prompts Registry

## Goal

Keep the current writing Skills registry as “Skills” and add a parallel “提示词” registry whose records contain reusable prompt content, immutable versions, publication state, archive lifecycle, and per-project availability.

## Confirmed Existing Behavior

- Admin uses Vue 3/TypeScript/Vite; backend uses Spring Boot/PostgreSQL/Flyway.
- `/admin/plugins` currently mounts the Skills registry and backend Skill data is `skill_definition`, `skill_version`, `project_skill`.
- Skills are listed in Agent context and loaded on demand through `load_skill`.
- Admin endpoints enforce `ADMIN`, audit writes, and project runtime reads use project authorization.

## Assumptions

- Prompt is a distinct business entity, not a renamed Skill. It uses `promptKey`, `title`, `description`, `content`, versions, publication, archive/restore, and project overrides.
- New prompts start as drafts. A content edit appends an immutable version. Metadata edits do not.
- Published prompts are available to projects by default; a project override can disable one. Global draft/archive state takes precedence.
- The Agent receives a compact list of available prompts and can call `load_prompt(promptKey)` for full content, parallel to Skills.
- Seed three representative built-in prompt drafts so administrators have examples without changing Agent behavior before publication.
- Hard deletion and approval workflows remain out of scope; archive is reversible.

## Prompt States

| State | Stored form | Agent behavior |
| --- | --- | --- |
| Draft | `enabled=false`, `archived_at=null` | Excluded from prompt directory and load |
| Published | `enabled=true`, `archived_at=null` | Listed unless project override is disabled; content loads on demand |
| Archived | `archived_at!=null`, `enabled=false` | Excluded; recoverable as draft |

## API

Admin base `/api/v1/admin/prompts`: `GET /` supports `q,status,page,pageSize,sortBy,sortDir`; `GET /{id}` returns current content and version history; `POST /` creates draft v1; `PUT /{id}` updates metadata/content and appends content versions; `PATCH /{id}/status` accepts `PUBLISHED|DRAFT`; `POST /{id}/archive`; `POST /{id}/restore`; `GET /{id}/projects`; `PUT /{id}/projects/{projectId}` stores explicit `enabled` override.

Project runtime base `/api/v1/projects/{projectId}/prompts`: `GET /` returns enabled prompt summaries; `GET /{promptKey}` returns the current content. Both require existing project view authorization.

## UI

- Rename the current navigation and page title to “Skills”.
- Add a separate “提示词” navigation route with the same registry interactions and visual structure.
- Keep query, status, page, sorting and selected detail in the URL.
- Validate keys/content, preserve form input on failure, confirm disruptive status changes, and refresh list/detail after mutations.
- Runtime Agent uses prompts only when published and available to its selected project.
