# Skill Bundle Support Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Extend the writing Skill registry so a root Skill can describe a modular Bundle with child modules and resource counts, while keeping existing flat Skills and runtime loading compatible.

**Architecture:** Add optional Bundle metadata and module rows to the existing registry tables. Admin APIs return Bundle metadata and modules; the runtime continues loading the root instruction and exposes the module manifest to callers without loading the full asset tree. The admin detail drawer presents Bundle status, module count, resource count, and module paths.

**Tech Stack:** PostgreSQL/Flyway, Spring JDBC, Java records, Vue 3, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-10-17-skills-registry-workflow.md` plus the user's requested third-stage Bundle support.

## Global Constraints

- Existing flat Skills and four seeded Skills remain valid.
- Skill identifiers remain lowercase ASCII slugs.
- A Bundle is metadata and a module manifest; module instructions are not duplicated into the root instruction body.
- Archived or globally disabled Skills stay unavailable at runtime.
- Project-level enablement continues to apply to the root Skill.

## Review Focus

- Existing flat records must return an empty module list and zero resources.
- Archived/disabled Bundles must not appear in project runtime lists or load results.
- Duplicate module paths must be rejected during import/update.
- A Bundle with no modules remains a valid ordinary Skill.
- The UI must render long module paths without expanding the drawer width.

### Task 1: Persist Bundle Metadata

**Files:**
- Create: `backend/src/main/resources/db/migration/V17__skill_bundle_support.sql`
- Modify: `backend/src/main/java/com/aiwriter/backend/admin/SkillAdminController.java`

- [x] Add nullable `bundle_type`, `source_path`, `module_count`, and `resource_count` fields to `skill_definition`.
- [x] Add `skill_module` with `(skill_id, module_path)` uniqueness, title, relative path, instruction size, resource count, and sort order.
- [x] Extend detail/list records and queries with Bundle metadata.

### Task 2: Bundle Module API and Runtime Manifest

**Files:**
- Modify: `backend/src/main/java/com/aiwriter/backend/admin/SkillAdminController.java`
- Modify: `backend/src/main/java/com/aiwriter/backend/skill/service/SkillRegistryService.java`
- Modify: `backend/src/main/java/com/aiwriter/backend/skill/service/JdbcSkillRegistryService.java`
- Modify: `backend/src/main/java/com/aiwriter/backend/skill/controller/SkillController.java`

- [x] Add module records to admin detail responses and a `PUT /admin/skills/{id}/bundle` replacement endpoint.
- [x] Validate module paths, uniqueness, nonnegative counts, and bundle type values.
- [x] Return a module manifest with runtime `LoadedSkill` while preserving existing fields.
- [ ] Add focused backend tests for flat, Bundle, disabled, archived, and duplicate-path cases.

### Task 3: Admin UI Bundle Presentation

**Files:**
- Modify: `admin-console/src/api/admin/skills.ts`
- Modify: `admin-console/src/views/admin/SkillsRegistryView.vue`
- Modify: `admin-console/src/views/admin/__tests__/SkillsRegistryView.spec.ts`

- [x] Extend TypeScript models for Bundle metadata and modules.
- [x] Show a Bundle badge, source path, module/resource counts, and a compact module list in the detail drawer.
- [x] Keep the existing editor compatible; allow Bundle metadata and module manifest editing.
- [x] Add UI tests for flat and Bundle detail rendering and Bundle submission.

### Task 4: Import Preparation and Verification

**Files:**
- Create: `backend/src/main/java/com/aiwriter/backend/admin/SkillBundleImportService.java`
- Create: `backend/src/test/java/com/aiwriter/backend/admin/SkillBundleImportServiceTest.java`
- Modify: `admin-console/src/views/admin/SkillsRegistryView.vue`

- [ ] Add a parser-facing service contract that maps a root `SKILL.md` plus module manifest into validated registry payloads.
- [x] Keep filesystem scanning out of request handlers; the registry accepts normalized metadata so a later local-folder importer can call it.
- [x] Verify project build, backend compile, frontend typecheck, and focused Vitest tests.
