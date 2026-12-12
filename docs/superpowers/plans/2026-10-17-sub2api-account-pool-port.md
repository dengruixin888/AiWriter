# Sub2API Account Pool Port Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Port the Sub2API account-pool workflow into the current AiWriter project instead of maintaining a reduced single-provider page.

**Architecture:** Keep the current AiWriter Java/Spring Boot service, JWT identity, PostgreSQL/Flyway, and Vue admin console. Add a compatibility domain for Sub2API accounts, proxies, groups, credentials, runtime state, and account-management endpoints. Reuse the existing copied `AccountsView.vue` and its API contract, adapting only transport/auth/storage details.

**Scope:** Core account pool first (CRUD, groups, proxies, credentials, status, scheduling, bulk actions, test/models, usage/state envelopes), followed by provider-specific OAuth/token refresh and quota integrations where the current Java runtime has an equivalent. Do not delete existing AiWriter provider/project tables.

## Migration Units

- `accounts`, `account_groups`, `groups`, and `proxies` schema with JSONB credentials/extra fields.
- Admin account API compatibility under `/api/v1/admin/accounts`.
- Admin groups/proxies compatibility needed by account filters and forms.
- AES-GCM credential encryption and redacted account DTOs.
- Runtime state fields for status, schedulable, errors, rate limits, expiry, priority, concurrency, and load factor.
- OpenAI-compatible test/models path using the existing Java HTTP gateway.
- Placeholder-but-contract-correct usage/stat endpoints until AiWriter usage records can be mapped fully.
- Focused tests for CRUD, auth, validation, bulk updates, deletion cleanup, and response shape.

## Explicitly Deferred Until Core Port Is Green

- Provider-specific OAuth browser flows.
- CRS synchronization.
- Provider-specific quota APIs and account refresh workers.
- Redis-backed concurrency counters and scheduler score parity.

These remain in the migration queue; the UI contract stays compatible so they can be filled without another page rewrite.
