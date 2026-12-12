# Desktop Model Distribution Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make every authenticated AiWriter desktop client receive the models configured by the administrator.

**Architecture:** Treat `/api/v1/models/catalog` as the global distribution contract. The backend aggregates enabled `llm_provider/llm_model` rows and active account-pool models stored in account metadata, removes duplicates, exposes only non-secret model metadata, and emits a catalog version based on persisted update timestamps. The existing desktop bridge already calls `llm_catalog`; it will normalize, cache, and refresh the remote catalog so all clients converge without per-device manual configuration.

**Tech Stack:** Spring Boot 3.3, Java 21, JdbcTemplate, PostgreSQL/Flyway, Vue/Tauri bridge JavaScript, Vitest/Node tests.

## Global Constraints

- Never expose API keys, OAuth tokens, proxy credentials, or encrypted credential fields in the catalog.
- Include only enabled global Providers and non-deleted, schedulable account-pool models.
- Preserve the existing built-in default model when no configured upstream model exists.
- Keep the existing `/api/v1/models/catalog` route and `llm_catalog` bridge command stable.
- Desktop clients remain local-first; the catalog controls model availability/selection, while request execution continues through existing gateway/provider paths.

## Review Focus

- A newly configured model appears for a fresh desktop catalog request without reinstalling the client.
- Disabled/deleted models disappear after the catalog version changes.
- Duplicate model IDs from multiple providers are returned once with deterministic ordering.
- Unauthenticated requests remain rejected by the existing security chain.
- A failed catalog fetch falls back to the last local catalog instead of wiping selections.

### Task 1: Backend global catalog

**Files:**
- Modify: `backend/src/main/java/com/aiwriter/backend/ai/provider/ModelCatalogController.java`
- Modify: `backend/src/main/resources/db/migration/V15__sub2api_account_pool_core.sql` or add the next Flyway migration if a catalog metadata column is required.
- Test: `backend/src/test/java/com/aiwriter/backend/ai/provider/ModelCatalogControllerTest.java`

- [ ] Aggregate enabled `llm_provider/llm_model` rows and active account-pool model metadata.
- [ ] Return stable fields (`id`, `name`, `description`, `supportsTools`, `supportsStreaming`, `contextWindow`, `tier`, `source`, `updatedAt`) plus `catalogVersion`, `updatedAt`, and `sync` metadata.
- [ ] Exclude credentials and inactive/deleted rows; preserve the configured default model as fallback.
- [ ] Add tests for aggregation, dedupe, filtering, empty fallback, and auth behavior.

### Task 2: Persist account-pool model metadata

**Files:**
- Modify: `backend/src/main/java/com/aiwriter/backend/admin/AccountPoolAdminService.java`
- Modify: `backend/src/main/java/com/aiwriter/backend/admin/AccountPoolAdminController.java`
- Test: `backend/src/test/java/com/aiwriter/backend/admin/AccountPoolAdminServiceTest.java`

- [ ] When account model discovery succeeds, persist the discovered model IDs and metadata into `accounts.extra` under a non-secret catalog field.
- [ ] Expose an explicit admin sync endpoint response that reports the discovered models and catalog update timestamp.
- [ ] Ensure account deletion, disablement, and recovery update the catalog eligibility correctly.

### Task 3: Desktop catalog convergence

**Files:**
- Modify: `frontend-bridge.js`
- Modify: `client/src/api-client.ts` or `client/src/contracts.ts` if a typed catalog contract is needed.
- Test: `client/scripts/test-frontend-bridge.mjs`

- [ ] Normalize the remote catalog shape and cache the last successful result locally.
- [ ] On `llm_catalog`, fetch the remote catalog for authenticated desktop users and return the cached catalog on transient failure.
- [ ] Preserve selected models that remain available and clear selections only when the model is removed or disabled.
- [ ] Verify a newly configured model and a disabled model converge on the next catalog refresh.

### Task 4: Verification

- [ ] Run backend Maven tests and the focused catalog tests.
- [ ] Run `pnpm run typecheck`, i18n checks, frontend bridge tests, and production build.
- [ ] Verify no catalog response contains `api_key`, `refresh_token`, `access_token`, `credentials_ciphertext`, proxy password, or OAuth session data.
