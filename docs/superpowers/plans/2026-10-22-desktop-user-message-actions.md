# Desktop User Message Actions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add copy, withdraw, retry, and long-message expand/collapse controls to desktop user messages.

**Architecture:** Add a desktop-only action row to the recovered chat bundle through an idempotent source-asset patch included in the web staging pipeline. Retry reuses the existing regeneration action; withdrawal removes the selected user message and contiguous assistant/tool messages before the next user message, through matching local Tauri and cloud API persistence operations.

**Tech Stack:** React bundle patching with Node.js, Tauri/Rust commands, Spring Boot, JavaScript bridge tests, Rust and Maven tests.

**Spec:** User request in this chat: add the message actions previously identified as absent: copy, withdraw, retry, and collapse.

## Global Constraints

- Show action controls on desktop only and hide them while a chat is streaming.
- Copy the visible user-message text.
- Withdraw a user message together with following non-user messages up to (but excluding) the next user message.
- Keep the existing long-message expand/collapse threshold and behavior.
- Reuse current UI/store conventions and keep local and cloud persistence consistent.

## Review Focus

- A message with no following assistant response can still be withdrawn and cannot be retried.
- A later user turn remains in the session after an earlier turn is withdrawn.
- An empty or unknown ID list deletes no messages and leaves session data intact.
- A retry against a persisted message without context metadata falls back to empty skills/files.
- Mobile rendering remains unchanged.

---

### Task 1: Persist Message Withdrawal

**Files:**
- Modify: `client/src-tauri/src/commands.rs`
- Modify: `client/src-tauri/src/lib.rs`
- Modify: `frontend-bridge.js`
- Modify: `backend/src/main/java/com/aiwriter/backend/chat/controller/SessionController.java`
- Test: `client/scripts/test-frontend-bridge.mjs`
- Test: Rust unit tests in `client/src-tauri/src/commands.rs`
- Test: backend chat controller tests

**Interfaces:**
- Produce bridge command `delete_messages({ sessionId, messageIds }) -> { deleted: number }`.
- Native command `local_session_delete_messages(session_id, message_ids) -> Result<usize, String>`.
- Cloud route `DELETE /api/v1/sessions/{sessionId}/messages` with JSON body `{ messageIds: string[] }`.

- [ ] **Step 1: Add tests** for native and cloud bridge routing, empty ID lists, and deletion limited to the supplied session.
- [ ] **Step 2: Run the focused tests** and confirm the new command/route is not yet available.
- [ ] **Step 3: Implement** atomic local session-file filtering, the registered Tauri command, bridge routing, and an edit-authorized transactional cloud endpoint.
- [ ] **Step 4: Run the focused tests** and confirm only the requested message IDs are removed.

### Task 2: Add Desktop Message Controls

**Files:**
- Create: `client/scripts/patch-message-actions.mjs`
- Modify: `client/scripts/stage-web-dist.ps1`
- Modify: `assets/index-CQbDFu4o.js`
- Modify: `assets/index-BTWymUla.css`
- Modify: `client/web-dist/assets/index-CQbDFu4o.js`
- Modify: `client/web-dist/assets/index-BTWymUla.css`

**Interfaces:**
- Consume bridge command `delete_messages` and the existing store `regenerate(assistantMessage)` action.
- Produce a visible desktop toolbar with `复制`, `撤回`, and `重试`; keep the existing conditional `展开`/`收起` control.

- [ ] **Step 1: Add an idempotence check** for the expected toolbar markup and retry context fallback.
- [ ] **Step 2: Implement** copy, paired-message withdrawal with confirmation, retry through the paired assistant response, and store/cache refresh after withdrawal.
- [ ] **Step 3: Add matching styles** using existing message-action tokens and register the patch in web staging.
- [ ] **Step 4: Run the frontend staging/check scripts** and verify mobile output contains no new toolbar.

### Task 3: Verify The Integrated Flow

**Files:**
- Test: `client/scripts/check-user-frontend.mjs`
- Test: client bridge and native command tests
- Test: backend chat controller tests

- [ ] **Step 1: Add or update frontend assertions** for desktop controls, streaming visibility, and unchanged long-message collapse behavior.
- [ ] **Step 2: Run** the client bridge tests, user frontend check, Rust tests, and backend tests.
- [ ] **Step 3: Inspect** staged bundle and stylesheet for duplicate patching, unintended mobile markup, and correct action labels.
