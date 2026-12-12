# Skills Registry Workflow

## Product Scope

The admin registry maintains reusable writing instructions consumed by the AiWriter agent. Administrators create and edit definitions, publish or disable them, inspect immutable instruction history, archive/restore old definitions, and manage per-project enablement overrides.

## Evidence And Assumptions

Confirmed in the existing project:

- The admin route is `/admin/plugins`, titled “Skills 注册表”.
- PostgreSQL already stores `skill_definition`, immutable-looking `skill_version` rows, and `project_skill` overrides.
- Runtime list/load uses globally enabled skills for a project, unless that project's `project_skill.enabled` value disables the skill.
- Runtime access is already guarded by project membership; admin management is guarded by the `ADMIN` role.
- The initial migration seeds four built-in writing skills.

Assumptions adopted for this workflow:

- One administrator can publish immediately; review approval is not represented in current UI or schema.
- New skills start as drafts. Restoring an archived skill returns it to draft so recovery never republishes content implicitly.
- Editing title/description updates metadata. Editing instruction text appends a new immutable version; the skill identifier is fixed after creation.
- Global publication exposes the skill to projects by default. Per-project overrides may disable or explicitly retain it. A project override does not bypass global disable/archive.
- Archive is reversible and preserves versions/project overrides. There is no hard-delete action because the existing schema/runtime has no dependency review or deletion audit workflow.
- Existing seeded data remains the source of built-in skills; the admin UI does not create browser-only sample data.

Product questions that can be revisited later: approval stages, categories/tags, user-group distribution, hard deletion, and explicit allow-list distribution instead of global default availability.

## Entities

### SkillDefinition

`id` UUID, `skillName` unique stable key, `title` (1-180 chars), `description` (1-500 chars), `builtin`, `enabled`, `archivedAt`, `createdAt`, `updatedAt`.

`skillName` must match `^[a-z][a-z0-9_]{1,99}$`. `enabled=true` means globally published unless archived.

### SkillVersion

`skillId`, monotonically increasing integer `version`, nonblank `instructions` (maximum 100000 chars), `createdAt`. A changed instruction body creates a new row; existing rows are never updated or deleted by this workflow. The highest version is the current version.

### ProjectSkillOverride

Composite identity `(projectId, skillId)`, boolean `enabled`. Missing row inherits global publication. A row records an explicit per-project choice. Project deletion cascades through the existing foreign key.

## State And Transitions

| State | Stored form | Runtime behavior |
| --- | --- | --- |
| Draft / disabled | `enabled=false`, `archivedAt=null` | Hidden from runtime list and load |
| Published | `enabled=true`, `archivedAt=null` | Available unless the project has `enabled=false` override |
| Archived | `archivedAt!=null`, `enabled=false` | Hidden from runtime list and load; recoverable |

Allowed transitions: create -> draft; draft -> published; published -> draft; draft/published -> archived; archived -> draft via restore. Archived skills must be restored before edit, publish, or project override changes. Metadata-only edits preserve the version; instruction edits append one version. All writes are transactional with an audit record.

## API Contract

Base path: `/api/v1/admin/skills`. All routes require authentication and the backend `ADMIN` role. JSON uses camelCase. List fields have bounded page size (1-100); default 20. `sortBy` accepts `title`, `skillName`, `version`, `createdAt`, `updatedAt`; direction accepts `asc`/`desc`.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/` | Search `q`, filter `status=all|published|draft|archived`, sort/page. Returns `{items,total,page,pageSize}`. |
| GET | `/{skillId}` | Definition, current instructions, all versions newest-first, and project override count. |
| POST | `/` | Create draft with version 1. Body: `skillName,title,description,instructions`. |
| PUT | `/{skillId}` | Update `title,description,instructions`; append a version only when instructions differ. |
| PATCH | `/{skillId}/status` | Body `{status:"PUBLISHED"|"DRAFT"}`. |
| POST | `/{skillId}/archive` | Disable and archive, preserving history/overrides. |
| POST | `/{skillId}/restore` | Clear archive marker and restore as draft. |
| GET | `/projects` | List non-deleted projects for admin distribution workflows. |
| GET | `/{skillId}/projects` | Return each non-deleted project and effective override value. |
| PUT | `/{skillId}/projects/{projectId}` | Persist explicit project override. Body `{enabled:boolean}`. |

Errors use the existing backend `ApiError` envelope `{code,message,requestId,timestamp,details}`: `400 VALIDATION_FAILED` / `INVALID_SKILL_FILTER` / `INVALID_SKILL_SORT`; `401 AUTH_REQUIRED`; `403 FORBIDDEN`; `404 NOT_FOUND`; `409 SKILL_NAME_EXISTS` / `SKILL_ARCHIVED`; `500 INTERNAL_ERROR`. Unique and FK constraint conflicts use the existing generic `409 DATA_CONFLICT` handler.

## UI Behavior

- Search, state filter, page, page size, sort and selected detail are stored in the route query, so refresh/back preserves context.
- The list supports loading, empty/no-match, retryable error and success feedback.
- Editing keeps form values after request failure. Saving is disabled while pending; mutations refresh the detail/list data.
- Publish/disable, archive and restore actions explain impact or require confirmation. Archive keeps a restore path.
- Per-project checkboxes save immediately, show request errors, and are disabled for archived records.
