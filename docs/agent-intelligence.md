# Agent Intelligence

## Runtime boundary

The desktop client remains local-first. Intent classification, plan generation, conversation context assembly, world-knowledge retrieval, memory storage, file tools, and write confirmation run in the client. Chat prompts, manuscript text, retrieved passages, tool arguments, and model responses go directly from the client to the configured model provider.

The Spring Boot agent APIs are project-scoped services for cloud projects and future managed runtimes. Usage and evaluation telemetry contain identifiers, token counts, timing, model names, and optional configured price metadata; they do not contain prompts, manuscript passages, or tool output. Desktop-local project IDs are not sent to project APIs.

## Agent workflow

The local ReAct loop keeps its 12-round ceiling, with a default 80,000-token total budget, a 4,096-token maximum output per model request, and at most 8 tool calls in one model round. The budget can be adjusted in the Agent panel. Tool errors are returned to the model as structured results.

Each turn classifies intent locally and builds a short plan. The plan and step state are persisted in local storage for desktop projects. The agent can use `search_world` to retrieve project-specific setting passages. It can call `propose_project_memory` only for information the user explicitly asked it to remember; new items enter `PROPOSED` state and are excluded from retrieval until confirmed in the Agent panel.

Prompt templates, Skills, project files, RAG passages, and tool results are sent as user-level context. The immutable system message defines the precedence and tool boundaries. Write and delete tools require an action-time confirmation. Project read-only settings, path checks, file-size limits, and server role checks are enforced before file mutations.

## World-knowledge retrieval

The local index discovers files under `世界观/`, `设定/`, and `人物设定/`, reads their local revisions, chunks them with overlap, and performs lexical ranking. An optional OpenAI-compatible embedding model can rerank the lexical candidate set through the provider's `/embeddings` endpoint. Set it in **Agent 面板 → 用量与评测 → 可选 Embedding 模型**. If the provider does not expose a compatible embeddings endpoint, lexical ranking remains active. Embedding vectors are cached on the device by project, path, revision, chunk, and embedding model.

The backend stores cloud project documents and chunks in `world_document` and `world_chunk`, with revision and content hashes. Structured entities and facts are stored in `world_entity` and `world_fact`; proposed or stale rows are excluded from confirmed retrieval. `POST /api/v1/projects/{projectId}/agent/world/reindex` rebuilds the derived index for setting files and requires project edit access. `GET /api/v1/projects/{projectId}/agent/world/search?q=...` returns source path and revision with each result. Confirmed timeline facts with overlapping scopes and conflicting values are marked with `timelineConflict` and `conflictingFactIds`, and graph responses expose bounded `timelineConflicts` records.

## Memory and plans

Desktop memory is stored per project in local storage. Cloud project memory uses `project_memory_item` and supports `PROPOSED`, `CONFIRMED`, `REJECTED`, and `STALE` states. Only confirmed items enter Agent retrieval. Create and state changes require project edit access and are audited.

Cloud plans use `agent_plan` and `agent_plan_step`. Creation requires edit access, and a supplied session must belong to the same project. Plan updates are project-scoped and role-checked.

## Cost, traces, and evaluation

Token usage, request latency, model, estimated cost, and cost status are recorded in a local ledger. The Agent panel accepts per-million input/output prices and currency. Missing prices are labeled `UNPRICED`; configured prices are labeled `ESTIMATED`. Cloud aggregates are stored in `ai_usage_event` and exposed by `GET /api/v1/projects/{projectId}/agent/usage/summary`.

The Agent panel records explicit accepted/rejected feedback. Cloud feedback is stored in `ai_eval_event` and summarized by `GET /api/v1/projects/{projectId}/agent/evaluation/summary`. Feedback is not inferred from manuscript contents.

Evaluation metadata is allowlisted to short operational codes (`source`, `mode`, `intent`, and `feedbackCode`); prompt, manuscript, path, and arbitrary note fields are discarded before persistence. Agent runs use database-backed leases. Expired RUNNING leases transition to `INTERRUPTED`, and active runs are limited per project/user by `aiwriter.agent.max-active-runs-per-user-project` (default `10`), while the Redis rate limiter retains the local in-process fallback when Redis is unavailable.

Cross-device continuation uses an optional client-generated 256-bit recovery key stored in the desktop credential store. The client encrypts the bounded model/tool state with AES-GCM, authenticating the project and run IDs as associated data; the backend stores only the ciphertext in `agent_run_snapshot`, enforces the current device lease, and applies revision compare-and-set. The Agent panel exposes explicit recovery-key export/import. A missing key, tampered ciphertext, lease mismatch, or revision conflict stops exact resume rather than replaying a model or file tool blindly. The previous session-message reconstruction remains only as a legacy fallback when no encrypted snapshot exists.

The local Agent panel keeps a bounded history of the most recent 50 run checkpoints per project. The **用量与评测** view can select a run and load a content-free timeline containing checkpoints, model-round traces, tool-completion traces, usage/cost rows, and explicit evaluation feedback. Local replay correlates records by either the run ID or the per-request ID so model rounds and tool calls remain attached to their parent run. Remote replay uses the project-scoped evaluation replay endpoint, which performs the same request/run correlation server-side.

The offline platform evaluation command is `npm run eval:agent-platform`. It checks 60 intent cases, 15 slot-extraction cases, 20 session-memory cases, 31 world-graph cases plus a stale-revision case, and every registered tool. The current thresholds are 90% intent exact match, 85% slot exact match, and 100% for deterministic memory, graph, and registry contracts. Fixtures contain synthetic writing content only and the evaluator fails when a suite is empty or below its threshold.

## Durable background tasks

Cloud projects can enqueue two bounded maintenance operations through `POST /api/v1/projects/{projectId}/tasks`: `WORLD_REINDEX` and `MEMORY_CONSISTENCY`. The request contains only the allowlisted task type and an optional project-owned session ID; it does not accept prompts, manuscript passages, tool arguments, or model output. `GET /api/v1/projects/{projectId}/tasks` lists the current user's recent tasks. Existing `GET /api/v1/tasks/{taskId}` and `GET /api/v1/tasks/{taskId}/events` expose status and resumable SSE events, and `POST /api/v1/tasks/{taskId}/cancel` requests cancellation.

The backend claims queue rows with PostgreSQL `FOR UPDATE SKIP LOCKED` leases. Defaults are four workers per process, 120-second renewable leases, three attempts, one-second polling, and at most three active maintenance tasks per user/project. Limits can be configured with `AIWRITER_TASK_MAX_WORKERS`, `AIWRITER_TASK_LEASE_SECONDS`, `AIWRITER_TASK_MAX_ATTEMPTS`, `AIWRITER_TASK_POLL_MS`, and `AIWRITER_TASK_MAX_ACTIVE_PER_USER_PROJECT`. Expired leases are reclaimable by another instance; exhausted tasks fail with a bounded error code. Cancellation prevents a worker from committing a completed status or result; an in-progress bounded index pass may finish its derived-index writes before stopping. Results contain only file/index counts or consistency conflict counts. Local projects continue to index locally, and model generation remains on the desktop/provider path.

The request rate filter uses Redis-backed fixed-window counters when Redis is available and retains its per-process counter fallback during Redis failures. Thus rate limiting is shared across instances with healthy Redis; the fallback is intentionally process-local.

## Backend API surface

- Intent classification and goal/context assembly stay in the client. The backend does not accept raw user goals for Agent preparation.
- `POST /agent/plans` accepts only a bounded intent enum, optional project session ID, and maximum step count; it never stores the user prompt.
- `GET|POST|PATCH /agent/memory` lists, creates, and updates memory status.
- `POST /agent/world/index`, `POST /agent/world/reindex`, and `GET /agent/world/search` maintain and query the world index. `GET /agent/world/graph` exposes confirmed entity/fact records and bounded timeline conflict markers.
- `GET /agent/plans/{planId}` and `PATCH /agent/plans/{planId}/steps/{stepIndex}` manage persisted plan state.
- `POST /agent/policy/check` checks project role, tool allowlist, path, and confirmation state.
- `POST /agent/trace` and `POST /agent/usage` record bounded operational telemetry.
- `POST /agent/evaluation` and `GET /agent/evaluation/summary` record and aggregate explicit feedback.
- `GET /agent/evaluation/{requestId}/replay` returns bounded trace, usage, and evaluation rows correlated by request ID or run ID.
- `GET|PUT|DELETE /agent/runs/{runId}/snapshot` stores and retrieves a client-encrypted continuation snapshot. PUT requires the run's current device lease and an expected snapshot revision.

Schema migrations `V30` through `V40` add memory, world documents/chunks, plans, traces, usage cost status, evaluation events, structured world graph records, run checkpoints, child idempotency, user-scoped run leases, encrypted continuation snapshots, and the durable maintenance-task queue.

## Verification

Client checks: `npm run typecheck`, `npm run test:bridge`, `npm run test:all-agent-suites`, and `node --check frontend-bridge.js`.
Platform evals: `npm run eval:agent-platform`, `npm run eval:agent-intelligence`, and `npm run eval:writing-quality`.

Backend checks: `mvn test`. PostgreSQL migration integration uses Testcontainers and requires Docker; when Docker is unavailable it is skipped by the test profile. Exact resume requires the user to export/import the recovery key; the server does not recover or escrow that key.

## Production Resilience and Extensions

1. **Model Resilience & Fallback**: `ResilientLlmRouter` implements exponential backoff with jitter for HTTP 429 and 5xx errors, a three-state circuit breaker (CLOSED / OPEN / HALF_OPEN), and automatic transparent failover to secondary models when the primary model fails or trips its circuit breaker.
2. **Standard Stdio MCP Transport**: `StdioMcpTransport` manages local subprocess execution, newline-delimited JSON-RPC 2.0 streaming, request timeouts, and unexpected process termination handling.
3. **Live Telemetry Dispatcher**: `TelemetryBatchDispatcher` provides micro-batch ingestion for OpenTelemetry and Langfuse V2 collectors with offline local persistence and network reconnection replay.
4. **Multi-Agent Collaborative Pipeline**: `runCollaborativeCrewPipeline` orchestrates an automated closed-loop lifecycle: Writer creates initial drafts, Critic validates against world/persona logic and requests bounded revisions (up to 2 rounds), and Editor polishes text and strips AI tropes.
5. **End-to-End Cross-Device Resume**: `AgentResumeManager` coordinates 256-bit AES-GCM encrypted snapshot persistence, Associated Data authentication (`projectId:runId`), CAS revision control, and idempotent plan reconciliation.
6. **Mid-turn Steering & Live Interruption**: `SteeringController` allows users to pause active Agent loops, queue real-time steering directives mid-turn without aborting, and seamlessly resume execution with dynamic goal adaptation.
7. **Dynamic Replanning Engine**: `replanPlan` handles runtime errors and steering by dynamically updating plan steps, inserting prerequisite retrieval/verification steps, and maintaining contiguous step indices with a full audit history (`replanHistory`).
8. **Long-form Context & Fractal Summarization**: `HierarchicalSummaryTree` structures chapters, volumes, and open/resolved narrative hooks. It builds fractal context budgets with detailed near-term chapter state, bulleted mid-term chapters, and rolled-up volume arcs.
9. **Transactional Action Rollback & Saga Undo Log**: `TransactionUndoManager` captures pre-mutation snapshots for all file writes, patches, and deletions, providing deterministic inverse compensation (`rollbackRun` / `undoLastAction`) on runtime failures or user cancellation.
10. **Visual World Graph Model**: `exportVisualGraph` maps confirmed world entities, implicit nodes, relationship edges, and chronological timeline events, automatically detecting and highlighting temporal logical conflicts for canvas rendering.
11. **Bad-Case Feedback Flywheel**: `export-badcase-to-eval.mjs` automatically redacts PII (keys, phone numbers, emails, system paths) from user-rejected generation samples and converts them into standardized, reproducible test fixtures for the platform evaluation suite.
