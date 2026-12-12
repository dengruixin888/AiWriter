# Prompts Registry Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rename the existing Skills entry and add an independent, persistent prompt registry with Agent runtime loading.

**Architecture:** Add prompt-specific PostgreSQL definition/version/project tables and Spring admin/runtime APIs. Add a parallel Vue admin route and typed API module; extend Agent context/tool dispatch with `list_prompts` and `load_prompt` backed by the selected project.

**Tech Stack:** Vue 3, TypeScript, Axios, Vitest, Java 21, Spring Boot 3, JdbcTemplate, Flyway, PostgreSQL.

**Spec:** `docs/superpowers/specs/2026-10-18-prompts-registry.md`.

## Global Constraints

- Keep Skills behavior and storage separate from Prompt behavior and storage.
- Admin mutations require `ADMIN`, are transactional, and write audit records.
- Existing project authorization remains required for runtime prompt access.
- Prompt content versions are append-only; archives restore as drafts.

## Review Focus

- Invalid/duplicate prompt keys produce client errors rather than 500 responses.
- Archived, draft, or project-disabled prompts never appear in Agent prompt lists or load results.
- Global prompt disable cannot be overridden by a project setting.
- Prompt route refresh/back preserves list filters and selected detail.
- Failed create/update leaves entered content intact.

---

### Task 1: Prompt persistence and runtime API

**Files:** Create V17 migration, `PromptRegistryService`, JDBC implementation, `PromptAdminController`, and prompt registry/runtime tests; modify `AgentLoopService` and `NovelAgentTools`.

**Interfaces:** Admin endpoints follow the spec. Runtime service exposes `listAvailablePrompts(UUID projectId)` and `loadPrompt(UUID projectId, String promptKey)`; Agent tools are `list_prompts` and `load_prompt(promptKey)`.

- [ ] Add isolated prompt definition/version/project tables and draft seeds.
- [ ] Implement admin CRUD, immutable content versioning, lifecycle, project overrides, authorization, and audit.
- [ ] Implement project-authorized runtime list/load and Agent prompt directory/tool flow.
- [ ] Test invalid, duplicate, archived, project-disabled, and valid prompt cases.

### Task 2: Parallel admin prompt workspace

**Files:** Create `admin-console/src/api/admin/prompts.ts`, `PromptRegistryView.vue`, and focused tests; modify `router/index.ts` and `AppSidebar.vue`.

**Interfaces:** Typed API exposes list/detail/create/update/status/archive/restore/project-list/project-override operations.

- [ ] Rename Skills route/navigation/page to “Skills”.
- [ ] Add “提示词” route with registry list, detail/history, create/edit, publish/disable, archive/restore, and project distribution.
- [ ] Preserve URL-backed state and include loading, empty, error, retry, validation, confirmation, and success states.
- [ ] Test route/UI workflows and API request contracts.

### Task 3: Verification

- [ ] Run focused frontend tests and typecheck/build.
- [ ] Run backend tests/package and validate V17 against the running local PostgreSQL migration path.
- [ ] Verify admin route and runtime endpoints are registered and protected as expected.
