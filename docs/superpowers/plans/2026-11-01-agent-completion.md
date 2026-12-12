# Agent Completion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans (recommended). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the remaining Agent platform work while preserving the local-first desktop boundary and produce a verified desktop build.

**Architecture:** Keep manuscript content, intent preparation, retrieval, and file tools on the desktop. Add focused TypeScript modules for tool registration, lightweight intent scoring, semantic session memory, and evaluation replay; expose bounded project-scoped Spring endpoints for structured world facts and resumable long runs. Keep generated/recovered UI assets staged through the existing `stage-web-dist.ps1` pipeline.

**Tech Stack:** TypeScript/JavaScript bridge, React/Tauri client, Spring Boot 3.3, PostgreSQL/Flyway, Node test scripts.

**Spec:** `docs/agent-intelligence.md` and the active Agent completion objective.

## Global Constraints

- Prompts, manuscript passages, retrieved content, tool arguments, and model responses stay on the desktop/provider path.
- Cloud telemetry remains bounded to identifiers, counts, timing, model names, costs, and explicit feedback.
- File mutations require project/path/version checks and action-time confirmation.
- Local Agent execution keeps the existing round, tool-call, and token budget limits.
- New schema changes are forward-only Flyway migrations.

## Review Focus

- Missing staged assets must fail with an actionable path and the packaged build must contain the repaired asset.
- Low-confidence or conflicting intent signals must fall back to `CHAT`/user selection without writing files.
- Proposed memories and extracted facts must stay out of retrieval until confirmation.
- Stale document revisions and timeline conflicts must be visible in retrieval/consistency responses.
- Long-run lease expiry, duplicate child orchestration, and replay pagination must remain idempotent.

### Task 1: Repair Asset Staging and Build Verification

**Files:**
- Create: `assets/prompt-icon.svg`
- Modify: `client/scripts/check-user-frontend.mjs` only if the expected path is incorrect
- Test: `client/scripts/check-user-frontend.mjs`, `client/scripts/stage-web-dist.ps1`

- [x] Add the missing icon at the path enforced by the frontend checker.
- [x] Stage the web distribution and rerun the user-frontend checker.
- [x] Run Tauri build and record the produced MSI/NSIS artifact paths.

### Task 2: Extract a Versioned Tool Registry

**Files:**
- Create: `client/src/tool-registry.ts`
- Modify: `client/src/contracts.ts`, `frontend-bridge.js`, `client/scripts/test-agent-children.mjs`

- [x] Define a registry entry contract with name, read/edit class, confirmation policy, and handler metadata.
- [x] Export the canonical local tool definitions and use them to build model tool specs.
- [x] Keep policy checks and tool dispatch behavior unchanged while removing duplicated tool-name lists.
- [x] Add registry coverage for read, write, delete, memory, and child-agent tools.

### Task 3: Add Lightweight Intent Scoring and Session Semantic Memory

**Files:**
- Create: `client/src/intent-router.ts`
- Create: `client/src/session-memory.ts`
- Modify: `frontend-bridge.js`, `client/src/local-agent.ts`
- Test: `client/scripts/test-agent-intelligence.mjs`

- [x] Implement deterministic rule features plus optional provider classifier callback; return intent, slots, confidence, evidence, and ambiguity.
- [x] Add bounded session summaries and decision records keyed by project/session, with size and expiry limits.
- [x] Use the router and summary in local preparation while keeping raw manuscript content local.
- [x] Cover low-confidence, conflicting, and explicit-write cases.

### Task 4: Structured World Facts and Timeline Retrieval

**Files:**
- Create: `backend/src/main/resources/db/migration/V37__agent_world_facts.sql`
- Modify: `backend/src/main/java/com/aiwriter/backend/agent/service/WorldKnowledgeService.java`
- Modify: `backend/src/main/java/com/aiwriter/backend/agent/controller/AgentController.java`
- Test: `backend/src/test/java/com/aiwriter/backend/agent/service/WorldKnowledgeServiceTest.java`

- [x] Add project-scoped entities, facts, and timeline events with source revision and confirmation state.
- [x] Add bounded create/list/search endpoints and include structured matches alongside chunks.
- [x] Exclude proposed facts from default retrieval and return conflict markers for overlapping timelines.
- [x] Add service tests for source revision, status filtering, and timeline conflict detection.

### Task 5: Evaluation Dataset, Cost Summary, and Replay Surface

**Files:**
- Create: `backend/src/main/resources/db/migration/V38__agent_evaluation_cases.sql`
- Modify: `backend/src/main/java/com/aiwriter/backend/agent/service/EvaluationService.java`
- Modify: `backend/src/main/java/com/aiwriter/backend/agent/controller/AgentController.java`
- Modify: `frontend-bridge.js`
- Test: `backend/src/test/java/com/aiwriter/backend/agent/service/EvaluationServiceTest.java`, `client/scripts/test-agent-intelligence.mjs`

- [x] Persist bounded evaluation events with optional redacted metadata.
- [x] Add project-scoped replay pagination and usage-cost aggregation endpoints.
- [x] Add local feedback/replay records and expose them through the Agent panel data model.
- [x] Verify telemetry does not accept prompt or manuscript fields.

### Task 6: Long-Run Lease and Rate-Limit Hardening

**Files:**
- Modify: `backend/src/main/java/com/aiwriter/backend/agent/service/AgentRunService.java`
- Modify: `backend/src/main/java/com/aiwriter/backend/agent/controller/AgentController.java`
- Modify: `backend/src/main/resources/application.yml`
- Test: `backend/src/test/java/com/aiwriter/backend/agent/service/AgentRunServiceTest.java`

- [x] Add bounded run recovery/listing and lease-expiry state transitions.
- [x] Add configurable per-user/project Agent run limits with local fallback when Redis is unavailable.
- [x] Keep child orchestration idempotent and checkpoint payloads bounded.
- [x] Cover expiry, duplicate claims, and per-project limits.

### Task 7: Full Verification and Release Artifact

- [x] Run `npm run typecheck`, `npm run test:bridge`, `npm run check:user-frontend`, and `node --check frontend-bridge.js`.
- [x] Run `mvn test` and record Docker-dependent skips separately.
- [x] Stage `client/web-dist`, run Tauri build, and verify the output timestamp/hash against the staged runtime and bridge.
- [x] Update `docs/agent-intelligence.md` with the implemented endpoints and known residual limits.

## Residual Follow-On Boundary

The current release supports exact continuation through a client-generated AES-GCM recovery key, bounded encrypted model/tool state, device-bound leases, and revision compare-and-set. The key is never escrowed by the server: a user must explicitly export it from one desktop and import it on another. Runs without a snapshot retain the legacy session-message reconstruction path, and a missing key, tampered ciphertext, lease mismatch, or revision conflict stops rather than replaying side-effecting tools.
