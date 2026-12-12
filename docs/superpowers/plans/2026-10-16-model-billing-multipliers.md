# Model Billing Multipliers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans (recommended). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add configurable per-model multipliers, point-based monthly subscription quotas, and an admin UI for operating those rules.

**Architecture:** Store exact model billing rules separately from provider/model credentials so operators can configure GPT, GLM, Claude, Kimi, and future model keys without changing provider records. Extend usage records with model and charged-point metadata; reserve estimated points before proxy execution and settle actual input/output points after completion. Keep the existing token quota as a backward-compatible fallback.

**Tech Stack:** Java 21, Spring Boot 3.3, JdbcTemplate, PostgreSQL/Flyway, Vue 3, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-10-16-model-billing-multipliers.md`

## Global Constraints

- Preserve existing AiWriter routes, UUID identifiers, admin role checks, and audit logging.
- Do not expose provider credentials or raw API keys in admin responses.
- Exact model keys are case-insensitive and stored lowercase.
- Existing plans with no point quota keep the current `monthly_token_limit` behavior.
- All usage mutations remain idempotent on `request_id`.

## Review Focus

- A missing model rule must use multiplier `1.0000` and remain billable.
- A disabled model rule must reject new proxy requests with a stable API error.
- A duplicate request ID must not double-charge points.
- A failed or empty model response must settle actual output tokens without creating phantom output usage.
- A legacy plan with `monthly_quota_points = 0` must continue enforcing its token limit.

---

### Task 1: Database model and migration

**Files:**
- Create: `backend/src/main/resources/db/migration/V13__model_billing_multipliers.sql`
- Modify: none outside the migration
- Test: `backend/src/test/java/com/aiwriter/backend/DatabaseMigrationIntegrationTest.java` if the existing migration assertion needs a version/column check

**Interfaces:**
- Produces `model_billing_rule` with exact-key uniqueness and `multiplier`, `tier`, `enabled` fields.
- Adds `subscription_plan.monthly_quota_points`.
- Adds `llm_usage_record.model_name`, `model_multiplier`, `estimated_points`, and `charged_points` with safe defaults and indexes for monthly aggregation.

- [x] **Step 1: Write the migration contract test or update the existing migration assertion**

Assert that the latest schema contains `model_billing_rule`, `subscription_plan.monthly_quota_points`, and usage billing columns.

- [ ] **Step 2: Run the migration test to verify the new assertions fail before the migration exists**

Run: `mvn -q -Dtest=DatabaseMigrationIntegrationTest test`

Expected: the new schema assertions fail or the test remains skipped when Docker is unavailable.

- [x] **Step 3: Add V13 migration**

Create the rule table, check multiplier bounds, add point-quota and usage columns with defaults, and add indexes for `(user_id, created_at)` and `(model_name, created_at)`.

- [ ] **Step 4: Run the migration test again**

Run: `mvn -q -Dtest=DatabaseMigrationIntegrationTest test`

Expected: PASS when Docker is available; otherwise only the documented environment skip remains.

### Task 2: Billing calculation and quota settlement

**Files:**
- Create: `backend/src/main/java/com/aiwriter/backend/control/ModelBillingService.java`
- Modify: `backend/src/main/java/com/aiwriter/backend/control/UsageQuotaService.java`
- Test: `backend/src/test/java/com/aiwriter/backend/control/ModelBillingServiceTest.java`, `backend/src/test/java/com/aiwriter/backend/control/UsageQuotaServiceTest.java`

**Interfaces:**
- `ModelBillingService.Rule ruleFor(String modelName)` returns normalized model key, multiplier, tier, and enabled state.
- `ModelBillingService.long calculatePoints(long inputTokens, long outputTokens, BigDecimal multiplier)` returns `ceil((input + 3 * output) * multiplier)`.
- `UsageQuotaService.reserve(UUID userId, UUID projectId, UUID requestId, long estimatedInputTokens, long estimatedOutputTokens, String modelName, String endpoint)` stores model/multiplier/estimated points and checks point quota or legacy token quota.
- `UsageQuotaService.settle(UUID requestId, long outputTokens)` updates output tokens and charged points idempotently.

- [ ] **Step 1: Write calculator tests**

Cover multiplier `1`, fractional multiplier rounding, zero output, missing rule fallback, disabled rule rejection, and invalid multiplier bounds.

- [ ] **Step 2: Run calculator tests to verify they fail**

Run: `mvn -q -Dtest=ModelBillingServiceTest test`

Expected: FAIL because the service does not exist.

- [x] **Step 3: Implement `ModelBillingService`**

Load exact lowercase keys from `model_billing_rule`, default missing keys to an enabled `1.0000` rule, and centralize the weighted-token calculation.

- [x] **Step 4: Extend `UsageQuotaService`**

Use `monthly_quota_points` when positive, include open reservations in the monthly check, keep the legacy token fallback, and write `estimated_points`/`charged_points` on the usage row.

- [ ] **Step 5: Add settlement and idempotency tests**

Assert a duplicate request ID does not create a second usage row or second point charge, and that settlement records actual output points.

- [ ] **Step 6: Run the quota tests**

Run: `mvn -q -Dtest=ModelBillingServiceTest,UsageQuotaServiceTest test`

Expected: PASS.

### Task 3: Apply rules to the model proxy

**Files:**
- Modify: `backend/src/main/java/com/aiwriter/backend/ai/proxy/ModelProxyController.java`
- Modify: `backend/src/main/java/com/aiwriter/backend/ai/model/OpenAiCompatibleModelFactory.java` only if model metadata needs a stable accessor
- Test: `backend/src/test/java/com/aiwriter/backend/ai/proxy/ModelProxyControllerTest.java`

**Interfaces:**
- Resolve the project model before quota reservation for both `/complete` and `/stream`.
- Pass the resolved `modelName` and an output reservation estimate to `UsageQuotaService`.

- [ ] **Step 1: Write proxy tests**

Assert the resolved model name is passed to quota reservation, disabled rules reject before an upstream request, and stream/complete both settle usage.

- [ ] **Step 2: Run proxy tests to verify they fail**

Run: `mvn -q -Dtest=ModelProxyControllerTest test`

Expected: FAIL because the existing proxy reserves before resolving the model and does not pass model billing metadata.

- [x] **Step 3: Move model resolution before reservation**

Resolve `OpenAiCompatibleModelFactory.ModelConfig` first, check the billing rule, reserve using model name and the configured output estimate, then execute the upstream call.

- [ ] **Step 4: Run proxy tests**

Run: `mvn -q -Dtest=ModelProxyControllerTest test`

Expected: PASS.

### Task 4: Admin model-billing API and plan quota fields

**Files:**
- Create: `backend/src/main/java/com/aiwriter/backend/admin/AdminModelBillingController.java`
- Modify: `backend/src/main/java/com/aiwriter/backend/admin/AdminController.java`
- Modify: `backend/src/main/java/com/aiwriter/backend/common/AuditService.java` only if an existing helper is required
- Test: `backend/src/test/java/com/aiwriter/backend/admin/AdminModelBillingControllerTest.java`

**Interfaces:**
- `GET /api/v1/admin/model-billing` lists rules without secrets.
- `PUT /api/v1/admin/model-billing/{modelKey}` validates `0.01..100`, normalizes the key, upserts the rule, and records `ADMIN_MODEL_BILLING_UPDATE`.
- Existing admin plan GET/POST/PATCH responses accept and return `monthly_quota_points`.

- [ ] **Step 1: Write controller contract tests**

Cover admin authorization, lowercase normalization, multiplier validation, upsert behavior, audit action, and plan quota serialization.

- [ ] **Step 2: Run the controller tests to verify they fail**

Run: `mvn -q -Dtest=AdminModelBillingControllerTest test`

Expected: FAIL because the controller and fields do not exist.

- [x] **Step 3: Implement the admin controller and plan field mapping**

Follow the existing `AdminController.requireAdmin` pattern and `JdbcTemplate` conventions. Return stable camelCase fields used by the admin console.

- [ ] **Step 4: Run controller tests**

Run: `mvn -q -Dtest=AdminModelBillingControllerTest test`

Expected: PASS.

### Task 5: Admin console configuration UI

**Files:**
- Modify: `admin-console/src/api/admin/aiwriter.ts`
- Modify: `admin-console/src/views/admin/AdminSubscriptionsView.vue`
- Test: `admin-console/src/views/admin/__tests__/AdminSubscriptionsView.modelBilling.spec.ts`

**Interfaces:**
- Add `aiwriterAdminAPI.modelBilling()` and `aiwriterAdminAPI.updateModelBilling(modelKey, payload)`.
- Add a `模型倍率` tab showing model key, tier, multiplier, enabled state, and last update time.
- Save operations must show success/error feedback and refresh the table.

- [ ] **Step 1: Write the API/UI tests**

Assert the list request path, update payload, multiplier validation feedback, loading state, empty state, and save refresh.

- [ ] **Step 2: Run the frontend tests to verify they fail**

Run: `pnpm vitest run src/views/admin/__tests__/AdminSubscriptionsView.modelBilling.spec.ts`

Expected: FAIL because the API methods and tab do not exist.

- [x] **Step 3: Implement API methods and the tab**

Reuse the current AiWriter admin page layout and modal patterns; do not introduce a second admin shell.

- [ ] **Step 4: Run frontend tests and typecheck**

Run: `pnpm vitest run src/views/admin/__tests__/AdminSubscriptionsView.modelBilling.spec.ts && pnpm run typecheck`

Expected: PASS.

### Task 6: Documentation and full verification

**Files:**
- Modify: `backend/docs/openapi.yaml`
- Modify: `docs/superpowers/specs/2026-10-16-model-billing-multipliers.md` if implementation clarifies a contract

- [ ] **Step 1: Document admin model-billing endpoints and plan quota fields**

- [ ] **Step 2: Run backend tests**

Run: `mvn -q test`

Expected: all executable tests pass; migration tests may be skipped only when Docker is unavailable.

- [ ] **Step 3: Run frontend verification**

Run: `pnpm vitest run src/views/admin/__tests__/AdminSubscriptionsView.modelBilling.spec.ts src/api/__tests__/adminUIRequest.spec.ts && pnpm run typecheck && pnpm exec vite build`

Expected: PASS; existing Vite chunking warnings may remain.

- [ ] **Step 4: Verify the admin page manually**

Open `/admin/subscriptions`, confirm the model-billing tab loads, edit a multiplier, refresh, and verify the saved value persists through the API.
