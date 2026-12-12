# Free and Custom-Service Membership Plan

**Goal:** Keep a single free membership with custom-service access, and remove model-point balances, usage billing, top-ups, and paid plans.

**Architecture:** The backend retains subscription and entitlement checks but exposes no model content, provider credentials, usage ledger, or payment workflow. Existing and newly created users receive the free plan with custom service enabled. The desktop continues to send custom-service requests directly to the configured provider.

**Tech Stack:** Spring Boot, PostgreSQL/Flyway, Vue 3 admin console, Tauri desktop bridge, TypeScript.

**Spec:** User request in this task.

## Global Constraints

- Preserve the existing source backup and unrelated workspace files.
- Do not route prompts, model responses, or provider API keys through the AiWriter backend.
- Preserve the custom-service entitlement check as an authorization-only API.
- Do not modify already-applied Flyway migrations; add a forward migration.

## File Map

- `backend/.../AdminController.java`: keep free-plan management and user assignment; remove prices and point aggregates.
- `backend/.../SubscriptionController.java`: return membership/entitlement state without quota calculations.
- `backend/.../control` and `backend/.../billing`: remove model-point, usage, and payment controllers/services.
- `backend/src/main/resources/db/migration`: add a migration that folds memberships into `free` and drops point/payment/model-usage storage.
- `client/src/contracts.ts`, `api-client.ts`, `frontend-bridge.js`: remove point, usage-ledger, and checkout contracts while preserving direct custom-service calls and entitlement checks.
- `admin-console/src/views/admin/AdminSubscriptionsView.vue` and user adapter/view: retain a focused free/custom-service membership view and remove point/payment controls.
- Relevant client, admin-console, and backend tests: assert the free/custom-service-only contract and removed billing surface.

## Tasks

- [ ] Add/adjust focused tests for custom entitlement and absence of billing/point bridge commands.
- [ ] Simplify backend membership APIs and remove unused model-point/payment APIs and services.
- [ ] Add a forward database migration that normalizes all users/subscriptions to `free`, enables custom service, and drops billing/model usage storage.
- [ ] Replace admin subscription/point UI with free-plan and custom-service entitlement controls; remove point fields from the AiWriter adapter.
- [ ] Remove client point/usage/payment contracts and bridge handlers; keep direct custom API requests and the entitlement-only request.
- [ ] Run backend, admin-console, bridge, typecheck, and packaging verification; rebuild AiWriter.
