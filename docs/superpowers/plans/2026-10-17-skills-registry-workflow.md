# Skills Registry Workflow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the admin Skills registry into a persistent catalog workflow for search, details, immutable versions, publication, archive/restore, and per-project enablement.

**Architecture:** Keep Vue 3 and Spring Boot/PostgreSQL. Add an admin-only REST controller over the existing skill tables, with Flyway additive metadata for archive/update timestamps. The admin page uses a typed API module and URL-backed search/status/page/detail state; the writing runtime keeps global-enabled defaults and existing per-project enable/disable overrides.

**Tech Stack:** Vue 3, TypeScript, Axios, Vitest, Java 21, Spring Boot 3, JdbcTemplate, Flyway, PostgreSQL.

**Spec:** `docs/superpowers/specs/2026-10-17-skills-registry-workflow.md`.

## Global Constraints

- Preserve the current frontend and backend stacks and routes.
- Admin mutations require `ADMIN` and write audit records.
- Version instructions are immutable; content edits append a version.
- Archived skills are hidden from runtime availability and can be restored.
- Existing project-level Skill override semantics remain unchanged.

## Review Focus

- Duplicate/invalid skill names return validation/conflict responses.
- Archived or globally disabled skills never load in the writing runtime.
- Paging and filtering return stable totals and never interpolate user sort input into SQL.
- Failed API mutations keep the editor open and preserve the entered values.
- Refreshing the registry retains search, state, page, and an open detail.

---

### Task 1: Persistent admin API

**Files:** Create `backend/src/main/resources/db/migration/V16__skill_registry_lifecycle.sql`, `backend/src/main/java/com/aiwriter/backend/admin/SkillAdminController.java`; modify `AdminController.java`, `JdbcSkillRegistryService.java`, and `DatabaseMigrationIntegrationTest.java`.

**Interfaces:** List `GET /admin/skills?q&status&page&pageSize&sortBy&sortDir` returns `{items,total,page,pageSize}`. Detail returns metadata, latest instructions, versions, and project count. Mutations are `POST /admin/skills`, `PUT /admin/skills/{id}`, `PATCH /{id}/status`, `POST /{id}/archive`, `POST /{id}/restore`, `GET /projects`, and `PUT /{id}/projects/{projectId}`.

- [ ] Add nullable archive timestamp and updated timestamp by migration.
- [ ] Add validated admin CRUD/lifecycle/project-override endpoints with audit logging.
- [ ] Filter archived records from runtime directory and load queries.
- [ ] Verify Java compilation and Flyway migration expectations.

### Task 2: Admin registry UI and service boundary

**Files:** Create `admin-console/src/api/admin/skills.ts`, `admin-console/src/views/admin/SkillsRegistryView.vue`, and focused tests; modify `admin-console/src/router/index.ts`.

**Interfaces:** The API module exposes typed `list`, `detail`, `create`, `update`, `setStatus`, `archive`, `restore`, `projects`, and `setProjectEnabled` operations.

- [ ] Replace the generic table route with the dedicated registry.
- [ ] Add URL-backed filters/pagination, detail/version history, validated create/edit, publish/disable, archive/restore, and project-level enablement.
- [ ] Provide loading, empty, request-error, success, and destructive-confirmation states.
- [ ] Verify API contracts and key user flows with Vitest.

### Task 3: End-to-end verification

**Files:** No additional files unless verification exposes a defect.

- [ ] Run focused frontend tests and typecheck.
- [ ] Run backend tests/build and frontend production build.
- [ ] Start the admin dev server and verify the Skills route renders.

