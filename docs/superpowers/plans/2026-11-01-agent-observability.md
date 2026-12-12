# Agent Observability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans (recommended). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the existing Agent eval, usage, and replay foundations into a repeatable multi-contract offline suite and a run-oriented cost/replay console.

**Architecture:** Keep evaluation deterministic and offline by exercising the local intent, memory, graph, and tool-registry modules against checked-in synthetic fixtures. Keep telemetry content-free; use existing run IDs, bounded trace events, usage summaries, and evaluation feedback to drive a run selector and chronological replay view in the existing Agent console.

**Tech Stack:** TypeScript modules, Node test/eval scripts, recovered `frontend-bridge.js`, Spring Boot evaluation/trace/usage APIs, Tauri staging and packaging.

**Spec:** `docs/agent-intelligence.md`, `docs/agent-world-graph.md`, and the current Agent completion objective in this thread.

## Global Constraints

- Keep project text, prompts, model outputs, and tool arguments out of cloud telemetry and checked-in evaluation results.
- Use synthetic local fixtures and stable IDs; do not make evaluations depend on network providers or a live database.
- Preserve the current local-first Agent executor and existing 12-round, 8-tool-call, and token-budget limits.
- Preserve edit confirmation, project scoping, and source revision provenance.
- Build packaged web assets only through `client/scripts/stage-web-dist.ps1` and `npm run tauri:build`.

## Review Focus

- Ambiguous mixed-intent input must preserve deterministic rule behavior and expose confidence/evidence in the eval result.
- Proposed or stale graph records must never count as retrieval hits.
- Model/tool trace payloads must exclude raw prompt, tool arguments, file paths, and output text.
- A run with no trace, usage, or evaluation records must render a stable empty state.
- Local-only and remote-project runs must be selectable without leaking records across project IDs.

---

### Task 1: Multi-Contract Offline Evaluation

**Files:**
- Create: `client/evals/agent-platform.json`
- Create: `client/scripts/evaluate-agent-platform.mjs`
- Modify: `client/package.json`
- Test: `client/scripts/test-agent-intelligence.mjs`

**Interfaces:**
- Consumes: `classifyIntent`, `extractSessionMemoryRecords`, `extractWorldGraph`, `searchConfirmedWorldGraph`, and `toolRegistryEntries` from `client/src/agent-runtime.ts`.
- Produces: `npm run eval:agent-platform`, a deterministic per-suite report with case counts, pass rates, and failed case IDs.

- [x] **Step 1: Add synthetic fixtures** with at least 60 intent+slot cases, 20 session-memory cases, 30 entity/fact/relationship/timeline cases, and one registry invariant case for every registered tool.
- [x] **Step 2: Run the evaluator before implementation** and confirm that the report identifies intentionally incorrect expected values or missing assertions rather than silently passing empty suites.
- [x] **Step 3: Implement the evaluator** with explicit required suite names, non-empty suite validation, intent exact-match threshold of 90%, slot exact-match threshold of 85%, 100% deterministic memory/graph/registry contract thresholds, and a non-zero exit code when any threshold fails.
- [x] **Step 4: Add regression assertions** for mixed intent, unanswered questions, stale source revisions, and owner-only/delete confirmation metadata.
- [x] **Step 5: Run `npm run test:agent-intelligence` and `npm run eval:agent-platform`**; record suite counts and thresholds in the evaluator output.

### Task 2: Run-Oriented Cost and Replay Console

**Files:**
- Modify: `frontend-bridge.js`
- Modify: `backend/src/main/java/com/aiwriter/backend/agent/service/EvaluationService.java` only if pagination or run correlation is missing
- Test: `client/scripts/test-frontend-bridge.mjs`
- Test: `backend/src/test/java/com/aiwriter/backend/agent/service/EvaluationServiceTest.java`

**Interfaces:**
- Consumes: `agent_run_list`, `agent_usage_summary`, `agent_evaluation_summary`, and `agent_evaluation_replay` bridge commands; replay rows already correlate request IDs and run IDs.
- Produces: a run selector and chronological detail view showing plan/checkpoint state, model rounds, tool completion status, usage/cost, and user evaluation without content-bearing fields.

- [x] **Step 1: Add bridge fixtures** for multiple local and remote runs with interleaved trace, usage, and feedback records; include empty and partially recorded runs.
- [x] **Step 2: Run the focused bridge test** and prove that local replay currently drops events whose `requestId` differs but whose `runId` matches, and that local run listing keeps only one checkpoint.
- [x] **Step 3: Persist a bounded local run history** from `checkpointAgentRun`, make local `agent_run_list` return deduplicated recent runs, and load local replay rows where either `requestId` or `runId` matches the selected run.
- [x] **Step 4: Add run selection and bounded remote replay loading** using the existing project-scoped run and replay APIs; keep the selected project and run IDs explicit in every request.
- [x] **Step 5: Render trace, usage, cost, and evaluation rows in event-time order** with stable empty/loading/error states and no prompt, output, file path, or argument rendering.
- [x] **Step 6: Add coverage** for project isolation, a run with no events, multiple pages/limits, and blocked/failed/completed tool statuses.
- [x] **Step 7: Run `npm run test:bridge`, `npm run check:user-frontend`, and the focused backend replay tests.**

### Task 3: Stage and Package the Observability Milestone

**Files:**
- Modify: `docs/agent-intelligence.md`
- Verify: `client/web-dist/`, `assets/agent-runtime.js`, Tauri MSI and NSIS outputs

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces: updated implementation notes and MSI/NSIS bundles containing the staged Agent console.

- [x] **Step 1: Update the Agent docs** to distinguish shipped local evaluation from backend feedback aggregation and to list telemetry fields explicitly.
- [x] **Step 2: Run `npm run typecheck`, `npm run test:conversation-memory`, `npm run test:agent-intelligence`, `npm run eval:agent-platform`, `npm run test:bridge`, and `npm run check:user-frontend`.** Also ran `eval:agent-intelligence`; all passed. Platform suites: intent 60/60, slots 15/15, session memory 20/20, world graph 31/31, tool registry 10/10.
- [x] **Step 3: Run `mvn test`**: 61 tests, 0 failures/errors, 1 Docker-dependent migration integration test skipped because no usable Docker engine was available.
- [x] **Step 4: Run `npm run tauri:build`**. Source/staged bridge SHA-256 both equal `619400B5C110AB3464B0D7C92833E826207D993DEFE32370174A0A8822E39C51`; source/staged `agent-runtime.js` SHA-256 both equal `6318C7E8E754B482EC8E8F44CBE551E9D235CD187F41B13C3282E58BAF9C1B74`. MSI and NSIS were regenerated at 2026-11-01 23:49.

## Follow-On Scope

Exact cross-device continuation remains a separate plan. The current runtime stores operational checkpoints and leases, then resumes from the last session user message; exact replay would require a portable checkpoint containing model/tool state. Before implementing it, decide whether that checkpoint is end-to-end encrypted with a user-recoverable key or server-managed encrypted-at-rest, since the choice changes key recovery and cloud data boundaries.
