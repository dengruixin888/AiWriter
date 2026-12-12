# Model Pricing Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Synchronize the admin model list with available channels and calculate point charges from configurable baseline-relative official model prices.

**Architecture:** Persist per-model prices with the existing model billing rule and persist global baselines/conversion in one singleton pricing-config row. Snapshot the full price configuration into each reserved usage record, then settle against that snapshot; expose the same catalog/rates in model management and remove the duplicate subscription-page editor.

**Tech Stack:** Java 21, Spring JDBC, PostgreSQL/Flyway, Vue 3, TypeScript, Vitest, Maven.

**Spec:** `docs/superpowers/specs/2026-10-21-model-pricing-management.md`

## Global Constraints

- Price values are per million tokens and all model/baseline price values use the same currency and unit.
- Missing model prices fall back to the corresponding baseline price.
- The conversion multiplier defaults to `100`.
- Point charges use `ceil` after multiplying baseline-relative token usage by the model and conversion multipliers.
- A request's price and multiplier inputs are snapshotted at reservation and remain fixed through settlement.
- The selected/default model appears before other models; stale models not discoverable from current providers/accounts are omitted.

## Review Focus

- Baseline input or output price is zero/negative: reject the configuration before it can produce division errors; test in Task 1.
- Fractional price/multiplier yields a fractional point: round up once after all factors; test in Task 1.
- Pricing settings change while a request is in flight: settlement keeps the reservation snapshot; test in Task 1.
- A saved billing rule has no current provider/account model: omit it from the admin model catalog; test in Task 2.
- Model catalog order changes while filtering/searching: keep the selected/default model first within the visible results; test in Task 2.

---

### Task 1: Price-Based Point Billing

**Files:**
- Create: `backend/src/main/resources/db/migration/V24__model_price_billing.sql`
- Modify: `backend/src/main/java/com/aiwriter/backend/control/ModelBillingService.java`
- Modify: `backend/src/main/java/com/aiwriter/backend/control/UsageQuotaService.java`
- Modify monthly-usage queries: `backend/src/main/java/com/aiwriter/backend/control/UsageController.java`, `SubscriptionController.java`, `admin/AdminController.java`, and `billing/service/PointTopupService.java`
- Test: `backend/src/test/java/com/aiwriter/backend/control/ModelBillingServiceTest.java` and `UsageQuotaServiceTest.java`

**Interfaces:**
- `ModelBillingService.Rule` supplies model key, decimal multiplier, enabled flag, and official input/output prices.
- `ModelBillingService.PricingConfig` supplies positive baseline input/output prices and a positive conversion multiplier defaulted to `100`.
- `ModelBillingService.calculatePoints(inputTokens, outputTokens, toolFeePoints, rule, config)` uses baseline-relative rates, adds existing flat tool-fee points after conversion, and rounds upward once.
- `UsageQuotaService.reserve` records model prices, baseline prices, model multiplier, and conversion multiplier; `settle` reads and uses those stored values.

- [x] **Step 1: Add billing tests** for baseline-relative input/output rates, fractional model and conversion multipliers, one final ceiling, invalid baseline prices, and compatibility of legacy monthly usage records.
- [x] **Step 2: Run focused backend tests** with `cd backend; .\mvnw test -Dtest=ModelBillingServiceTest,UsageQuotaServiceTest`; Maven resolution was blocked because Maven Central returned HTTP 403 for Testcontainers 1.19.8.
- [x] **Step 3: Add V24 schema** for model official prices, singleton baseline/conversion configuration, and per-request price/config snapshots; seed conversion multiplier `100` and neutral baseline prices `1.0`/`1.0`.
- [x] **Step 4: Implement price configuration and calculation** in `ModelBillingService`, validating positive baselines, non-negative prices, multiplier bounds, and decimal precision.
- [x] **Step 5: Snapshot and settle billing** in `UsageQuotaService`; use the reservation snapshot even if settings are subsequently edited.
- [x] **Step 6: Update usage/quota summaries** to count both `V2_PER_1K` and the new price-billing version without changing historical charges.
- [ ] **Step 7: Run focused backend tests**; production source compilation passes, but focused tests remain blocked by the unavailable Testcontainers artifact.

### Task 2: Synchronized Model Management and Pricing Controls

**Files:**
- Modify: `backend/src/main/java/com/aiwriter/backend/ai/provider/ModelCatalogService.java`
- Modify: `backend/src/main/java/com/aiwriter/backend/admin/ModelManagementController.java`
- Modify: `admin-console/src/api/admin/modelManagement.ts`
- Modify: `admin-console/src/views/admin/ModelManagementView.vue`
- Modify: `admin-console/src/i18n/locales/zh/admin/models.ts` and `admin-console/src/i18n/locales/en/admin/models.ts`
- Test: `backend/src/test/java/com/aiwriter/backend/ai/provider/ModelCatalogControllerTest.java`, `admin-console/src/api/__tests__/admin.modelManagement.spec.ts`, and a focused `ModelManagementView` test.

**Interfaces:**
- `GET /admin/model-management` returns currently discovered provider/account models, marks the configured selected/default model, and includes per-model pricing plus global pricing settings.
- `PUT /admin/model-management/models/{modelKey}` updates display/category/enabled, multiplier, and official input/output prices.
- `PUT /admin/model-management/pricing` updates baseline input/output prices and conversion multiplier.
- The frontend API normalizes the selected flag, numeric prices, and global settings; model row filtering preserves selected-first order.

- [x] **Step 1: Add backend/frontend tests** for selected-first ordering, stale-rule omission, live channel list refresh, price/config response normalization, and model/pricing update payloads.
- [x] **Step 2: Run focused tests** with Maven `-Dtest=ModelCatalogControllerTest` and Vitest `src/api/__tests__/admin.modelManagement.spec.ts`; frontend API/view tests pass, Maven resolution was blocked by the Testcontainers HTTP 403.
- [x] **Step 3: Make catalog discovery authoritative** by merging current enabled providers and eligible account models with the configured default, but never synthesizing rows from unmatched saved billing rules; mark and sort the selected/default model first.
- [x] **Step 4: Extend admin endpoints and API types** for model official prices and global baseline/conversion settings.
- [x] **Step 5: Add price controls to the model management surface**: editable official input/output price and decimal multiplier per model, plus a compact global pricing form with conversion default `100`; keep the existing refresh action fetching a fresh server catalog.
- [x] **Step 6: Add zh/en labels and focused view coverage** for prices, selected-first ordering, saving settings, errors, and refreshing channels.
- [ ] **Step 7: Run focused backend and frontend tests**; frontend focused tests, typecheck, and production build pass; backend tests remain blocked by Maven dependency resolution.

### Task 3: Remove Duplicate Subscription Model Billing UI

**Files:**
- Modify: `admin-console/src/views/admin/AdminSubscriptionsView.vue`
- Modify/remove obsolete UI API coverage only if no remaining caller: `admin-console/src/api/admin/aiwriter.ts`, `admin-console/src/api/__tests__/admin.aiwriter.modelBilling.spec.ts`
- Test: focused subscription-page coverage or the existing admin-console test suite.

- [x] **Step 1: Add a regression assertion** that “订阅与套餐” has no model multiplier tab, table, or editor while plan, top-up, order, and usage tabs remain.
- [x] **Step 2: Remove the modelBilling tab, table/dialog, state, and load/save handlers** from the subscription page; keep model multiplier edits exclusively in model management.
- [x] **Step 3: Run frontend verification** with `pnpm --dir admin-console test:run`, `pnpm --dir admin-console typecheck`, and `pnpm --dir admin-console build`; build and typecheck pass, full suite has six failures in existing auth/navigation tests.
- [x] **Step 4: Run backend verification** with `cd backend; .\mvnw test` and inspect the V24 migration/schema compatibility; `mvn compile` passes, test dependency resolution is blocked by HTTP 403.

