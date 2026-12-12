# Durable Agent Tasks Implementation Plan

> **For agentic workers:** Native execution is in progress in this task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add durable server-side background tasks for bounded Agent maintenance operations while keeping prompts, manuscript passages, and model calls on the desktop/provider path.

**Architecture:** Extend `ai_task` into a database-leased queue, expose project-scoped submission for world-index rebuild and memory consistency scans, and execute those handlers in a bounded Spring worker. Reuse the existing task status and SSE event APIs, with retry, cancellation, and restart recovery.

**Tech Stack:** Spring Boot 3.3, PostgreSQL/Flyway, JdbcTemplate, Spring scheduling, JUnit/Mockito.

**Spec:** `docs/agent-intelligence.md`, `docs/superpowers/plans/2026-11-01-agent-completion.md`.

## Global Constraints

- Never enqueue prompt, manuscript, tool-argument, or model-response content.
- Only allow known task kinds; validate project membership and session ownership at submission and execution.
- Claim tasks atomically with PostgreSQL row locking and a finite lease.
- Bound retry attempts, task output, worker concurrency, and queued task count per project/user.
- Keep existing local Agent execution and client-encrypted run snapshots unchanged.

## Review Focus

- Two workers racing for one queue row must yield one owner.
- Restarted/expired work must return to `QUEUED` without duplicate terminal events.
- Cancellation racing with completion must remain `CANCELLED`.
- Lost project access between enqueue and execution must fail without disclosing project content.
- User-supplied task types and payload fields must never become executable code or arbitrary stored manuscript text.

---

### Task 1: Durable Queue Schema and Submission API

**Files:**
- Create: `backend/src/main/resources/db/migration/V40__durable_agent_tasks.sql`
- Create: `backend/src/main/java/com/aiwriter/backend/task/controller/ProjectTaskController.java`
- Create: `backend/src/main/java/com/aiwriter/backend/task/service/TaskSubmissionService.java`
- Test: task submission service/controller tests

- [x] Add worker lease, attempt, and availability fields plus the two allowlisted maintenance task kinds.
- [x] Add project-scoped create/list endpoints; accept only task type and optional same-project session ID.
- [x] Enforce bounded active-task quotas and append `TASK_QUEUED` events.
- [x] Test allowlist, membership/session scoping, and quota behavior.

### Task 2: Leased Worker, Retry, and Recovery

**Files:**
- Create: `backend/src/main/java/com/aiwriter/backend/task/service/DurableTaskWorker.java`
- Modify: `backend/src/main/java/com/aiwriter/backend/task/service/TaskRecoveryService.java`
- Modify: `backend/src/main/java/com/aiwriter/backend/task/service/TaskRuntimeRegistry.java`
- Modify: backend application scheduling configuration
- Test: durable worker and recovery tests

- [x] Atomically claim `WORLD_REINDEX` and `MEMORY_CONSISTENCY` rows with `FOR UPDATE SKIP LOCKED` and bounded leases.
- [x] Execute existing indexed service operations; persist only bounded count summaries.
- [x] Emit start/retry/terminal events, prevent cancelled tasks from committing completion, and retry transient failures with bounded backoff.
- [x] Reclaim expired maintenance leases while preserving legacy client-owned task behavior.
- [x] Test atomic claim query, retries, cancellation races, exhausted leases, and content-free results.

### Task 3: Verification and Documentation

**Files:**
- Modify: `docs/agent-intelligence.md`
- Verify: backend tests and desktop package outputs

- [x] Document task types, endpoint, queue limits, worker leases, and the local model/data boundary.
- [x] Run backend tests: 71 tests, zero failures/errors, one Docker-dependent migration integration skip; migration test asserts V40 queue columns/constraint when Docker is available.
- [x] Rerun client typecheck, memory/Agent intelligence tests, platform evaluation, bridge tests, bridge syntax check, and user-frontend checker.
- [x] Run `npm run tauri:build`; MSI and NSIS regenerated at 2026-11-02 00:48. Source/staged bridge SHA-256: `59DB9989CC68BB8472E394FB5D2F6FBFD92CC1B2D4B946CBCE2CBDAD289B1C2B`; source/staged Agent runtime SHA-256: `95FD7809E2AA97625DB27C587A2D3C4F7D8654B08A2DFB0B04056236952D902A`.

## Remaining Scope

The durable worker currently runs bounded maintenance tasks, not server-hosted model generation or a general server-side Agent executor. Model and manuscript processing remain on the desktop/provider path; a managed runtime would need its own provider/key, tool execution, and data-retention contract before it can be added without changing that boundary.
