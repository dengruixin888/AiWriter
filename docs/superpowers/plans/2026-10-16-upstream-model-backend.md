# Upstream Model Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make the AiWriter “上游模型” admin page a real, persisted management workflow backed by the existing Java/PostgreSQL LLM provider architecture.

**Architecture:** Reuse `llm_provider`, `llm_model`, `SecretCryptoService`, `HttpLlmGateway`, JWT request identity, admin role checks, Flyway, and the existing project model binding path. Replace the imported Sub2API-only account-pool surface with a focused AiWriter admin view for model connections: list, create, edit, delete, enable/disable, model discovery, and connection test.

**Tech Stack:** Spring Boot 3.3, Java 21, JdbcTemplate, PostgreSQL, Flyway, Vue 3, TypeScript, Vite, Vitest.

**Spec:** User request in the current conversation.

## Global Constraints

- Preserve existing project-scoped provider and model-selection behavior.
- Store API keys encrypted; never return plaintext credentials to the browser.
- Require authenticated administrators for all admin endpoints.
- Validate HTTP(S) provider URLs and reject malformed or disallowed private hosts using existing configuration.
- Keep `/admin/accounts` as the route and display name it already owns, but show “上游模型”.
- Do not migrate Sub2API-only OAuth, CRS, proxy-pool, quota-provider, or platform-specific account flows.

## Review Focus

- Missing/invalid credentials must produce a structured 4xx response and never persist partial rows.
- Disabled providers must remain queryable but must not be selected for future project model bindings.
- A failed test must return a gateway error without marking a healthy provider as enabled.
- Deleted providers must cascade their model rows and leave no dangling project binding.
- Existing databases must apply the migration without rewriting existing provider secrets.

### Task 1: Database and backend service

**Files:**
- Create: `backend/src/main/resources/db/migration/V14__upstream_model_admin.sql`
- Create: `backend/src/main/java/com/aiwriter/backend/admin/UpstreamModelAdminService.java`
- Modify: `backend/src/main/java/com/aiwriter/backend/ai/provider/JdbcLlmProviderService.java`
- Modify: `backend/src/main/java/com/aiwriter/backend/ai/model/OpenAiCompatibleModelFactory.java`

- [ ] Add provider metadata columns (`enabled`, `notes`, `platform`, `account_type`, `last_tested_at`, `last_error`, `updated_at`) with safe defaults.
- [ ] Implement encrypted credential persistence, pagination/filtering, validation, update/delete, enable/disable, model discovery, and test operations.
- [ ] Ensure project model resolution ignores disabled providers and clears invalid bindings after deletion.
- [ ] Add focused service tests for validation, redaction, and disabled-provider behavior.

### Task 2: Admin API contract

**Files:**
- Create: `backend/src/main/java/com/aiwriter/backend/admin/UpstreamModelAdminController.java`
- Create: `backend/src/test/java/com/aiwriter/backend/admin/UpstreamModelAdminControllerTest.java`

- [ ] Expose `/api/v1/admin/accounts` list/detail/create/update/delete endpoints.
- [ ] Expose `/api/v1/admin/accounts/{id}/status`, `/models`, and `/test` endpoints.
- [ ] Reuse the existing JWT `@RequestAttribute userId`, admin role lookup, `ApiException`, validation handler, and audit service.
- [ ] Return a stable paginated envelope and redacted credential status fields.
- [ ] Test unauthenticated, non-admin, malformed, missing-resource, and successful CRUD/test cases.

### Task 3: AiWriter frontend contract

**Files:**
- Create: `admin-console/src/api/admin/upstreamModels.ts`
- Create: `admin-console/src/views/admin/UpstreamModelsView.vue`
- Modify: `admin-console/src/router/index.ts`
- Modify: `admin-console/src/components/layout/AppSidebar.vue`
- Modify: `admin-console/src/i18n/locales/zh/admin/accounts.ts`
- Modify: `admin-console/src/i18n/locales/en/admin/accounts.ts`

- [ ] Replace the imported Sub2API account-pool page at `/admin/accounts` with a AiWriter-native page using only the implemented endpoints.
- [ ] Support search, status filter, pagination, create/edit form, encrypted API-key update semantics, enable/disable, delete, model discovery, and connection test.
- [ ] Keep visible naming consistent as “上游模型” and preserve the existing admin route.
- [ ] Add frontend API/component tests for request payloads, redacted editing, and error states.

### Task 4: Verification and compatibility audit

**Files:**
- Modify: `backend/src/test/java/com/aiwriter/backend/DatabaseMigrationIntegrationTest.java` if needed.
- Add/update focused frontend tests under `admin-console/src/views/admin/__tests__` and `admin-console/src/api/__tests__`.

- [ ] Run backend unit tests, migration integration test, and Maven package.
- [ ] Run frontend i18n, typecheck, focused tests, and production build.
- [ ] Confirm all requests emitted by the new page have matching backend routes and document intentionally omitted Sub2API-only flows.
