# AiWriter Admin Console Integration Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Create an independent `admin-console/` Vue 3 application by reusing the complete Sub2API admin interface, preserving its visual style while adapting authentication and compatible AiWriter management APIs.

**Architecture:** Copy the Sub2API frontend into an independent workspace. Keep its router, admin views, i18n, layout, and component styling. Replace the transport/auth boundary with a AiWriter adapter that accepts raw AiWriter responses and maps supported routes to `/api/v1/admin/*`; unsupported Sub2API-only operations return a typed feature-unavailable response so every migrated route remains renderable.

**Tech Stack:** Vue 3, TypeScript, Pinia, Vue Router, Vite, Axios, existing Sub2API dependencies.

**Spec:** Reuse `E:\AiWriter\recovered_src\sub2api\frontend` as an independent AiWriter management frontend, retaining the existing Sub2API style and migrating all backend modules.

## Global Constraints

- Independent frontend lives at `admin-console/`.
- Preserve Sub2API visual style and all admin routes/components.
- AiWriter API base defaults to `/api/v1` and is configurable with `VITE_API_BASE_URL`.
- Access tokens use AiWriter fields `accessToken` and `refreshToken`; refresh requests use `refreshToken`.
- Admin authorization remains server-enforced by `app_user.role = ADMIN`.
- No API keys or secret values are displayed in diagnostics or logs.
- Unsupported modules must render a clear unavailable state instead of failing on raw 404 responses.

## Review Focus

- Raw AiWriter responses versus Sub2API `{code,data}` envelopes: adapter tests cover both.
- AiWriter camelCase token fields versus Sub2API snake_case auth state: auth tests cover login, refresh, logout, and `/me`.
- UUID user identifiers versus numeric Sub2API IDs: admin tables render UUIDs without numeric assumptions.
- Empty/unsupported admin endpoints: views remain mounted and show unavailable status.
- AiWriter admin authorization failures: 401/403 use the existing Sub2API error surface.

### Task 1: Independent frontend copy

**Files:** Create `admin-console/` from `sub2api/frontend/` excluding dependency caches and build output; modify `admin-console/package.json`; create `admin-console/.env.example`.

- [ ] Copy the complete Sub2API frontend source, public assets, Vite config, lockfile, and tests into `admin-console/`.
- [ ] Rename package to `aiwriter-admin-console` and set dev port default to `5174`.
- [ ] Add `VITE_API_BASE_URL=/api/v1` example configuration.
- [ ] Verify all original admin route files exist in the new copy.

### Task 2: AiWriter transport and authentication adapter

**Files:** Modify `admin-console/src/api/client.ts`, `admin-console/src/api/url.ts`, `admin-console/src/api/auth.ts`, `admin-console/src/stores/auth.ts`; create `admin-console/src/api/aiwriterAdapter.ts`; test `admin-console/src/__tests__/aiwriterAdapter.spec.ts`.

- [ ] Normalize raw AiWriter JSON and Sub2API envelope responses.
- [ ] Map `accessToken`, `refreshToken`, and `userId` into the existing auth store shape.
- [ ] Map `/auth/me` raw AiWriter user data into the existing `User` type, preserving UUID strings.
- [ ] Use AiWriter refresh payload `{ refreshToken }` and response fields.
- [ ] Preserve existing token persistence keys so the copied UI remains unchanged.
- [ ] Add tests for raw/enveloped login, refresh, `/me`, 401, and 403 responses.

### Task 3: AiWriter admin API compatibility layer

**Files:** Create `admin-console/src/api/admin/aiwriter.ts`; modify `admin-console/src/api/admin/index.ts` and relevant `admin-console/src/api/admin/*.ts`; test `admin-console/src/__tests__/aiwriterAdminApi.spec.ts`.

- [ ] Map overview to `/admin/overview`.
- [ ] Map users to `/admin/users` and plan mutation to `/admin/users/{id}/plan`.
- [ ] Map usage to `/admin/usage`.
- [ ] Map audit to `/admin/audit`.
- [ ] Map plans/subscriptions to `/admin/plans` and AiWriter billing endpoints.
- [ ] Map manual order fulfillment to `/admin/billing/orders/{id}/fulfill`.
- [ ] Add a typed `FEATURE_UNAVAILABLE` response for unsupported Sub2API-only operations.
- [ ] Ensure all modules use the compatibility layer and do not hard-code a second base URL.

### Task 4: Full admin route/runtime migration

**Files:** Modify `admin-console/src/router/index.ts`, `admin-console/src/App.vue`, relevant `admin-console/src/views/admin/*.vue`, and `admin-console/src/types/*.ts`.

- [ ] Keep all existing Sub2API admin routes and navigation entries.
- [ ] Add AiWriter branding via configuration without changing the visual system.
- [ ] Ensure unsupported pages show the existing empty/error state and remain navigable.
- [ ] Preserve admin-only route guards using normalized AiWriter role `admin`.
- [ ] Keep public/user pages available where they do not conflict with AiWriter.

### Task 5: Serve and reverse-proxy integration

**Files:** Create `admin-console/README.md` and `admin-console/.env.example`; modify `admin-console/vite.config.ts` only as needed.

- [ ] Document standalone development at `http://127.0.0.1:5174`.
- [ ] Document production build output and reverse proxy `/api/v1` to Spring Boot `8081`.
- [ ] Keep admin frontend independently deployable from the AiWriter desktop client.

### Task 6: Verification

- [ ] Install dependencies in `admin-console/`.
- [ ] Run typecheck and targeted adapter tests.
- [ ] Run production build.
- [ ] Start dev server and verify `/login`, `/admin/dashboard`, `/admin/users`, `/admin/usage`, `/admin/audit`, `/admin/subscriptions`, and `/admin/settings` render without blank screens.
- [ ] Verify backend health and at least one authenticated admin API request against AiWriter.
