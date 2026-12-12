# Local Novel Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the book cloud-sync entry with a local aggregate novel directory, where each immediate child directory is one work and its Markdown/text files are edited in place.

**Architecture:** Tauri owns directory selection, scanning, filesystem access, timestamp conflict checks, and local sessions. The frontend bridge presents each work through the existing book/file/session contracts, while the staged recovered bundle replaces the old cloud panel with a directory picker panel. Account, subscription, model, and AI-service requests remain online.

**Tech Stack:** Rust, Tauri 2, `rfd`, JavaScript bridge, recovered Vite bundle, Node tests.

**Spec:** User decisions in this conversation: recurse through `.md`/`.txt`; show files as a flat list with complete relative paths; skip empty work directories and report the count; keep stable IDs and last-opened work in `.aiwriter/manifest.json`; keep sessions in `.aiwriter/sessions`; create new works under the aggregate root; retain per-work cloud import; check disk timestamps and preserve editor text on conflicts.

## Global Constraints

- A chosen aggregate root contains one novel per immediate child directory.
- Only `.md` and `.txt` files are surfaced; each is displayed under `小说目录` with its full relative path.
- Local novel contents and sessions are stored only in the selected aggregate directory.
- Cloud account, subscription, model, and AI service functions remain available; manuscript cloud sync is removed from the main work entry.
- External file changes must produce a save conflict without discarding the current editor buffer.

## Review Focus

- An absent or malformed manifest must recover stable IDs on the next scan; test new and existing manifest entries.
- Nested paths and Windows separators must remain valid while traversal paths stay inside a work root; test traversal rejection and nested file round-trips.
- Missing session storage must return an empty list rather than panic; test first-run session listing.
- External edits between read and save must return a conflict and leave disk content untouched; test timestamp mismatch.
- Cancelling or selecting an empty aggregate root must keep the prior library usable; test picker cancellation and skipped-directory reporting.

---

### Task 1: Local filesystem contract

**Files:**
- Modify: `client/src-tauri/src/commands.rs`
- Modify: `client/src-tauri/src/lib.rs`
- Modify: `client/src-tauri/Cargo.toml`

**Interfaces:**
- Produces Tauri commands for selecting/scanning a library, listing/reading/writing files, creating/renaming/deleting works and files, and local sessions.
- `LibraryScan` exposes root, books, skipped count, and last-opened book ID; file revisions expose content, modified timestamp, and size.

- [ ] Add filesystem tests for manifest stability, nested paths, missing sessions, traversal rejection, and timestamp conflicts.
- [ ] Run the Rust tests/check and correct the local command implementation.

### Task 2: Frontend bridge

**Files:**
- Modify: `frontend-bridge.js`
- Modify: `client/scripts/test-frontend-bridge.mjs`

**Interfaces:**
- Tauri desktop `list_books`, `scan_tree`, file CRUD, and session CRUD use the `local_library_*` and `local_session_*` commands.
- File tree items use group/dir `小说目录` and name as the complete path relative to the current work directory.
- Browser preview keeps its existing mock/cloud behavior; account and model service calls remain unchanged.

- [ ] Add bridge assertions for local work mapping, flat relative-path files, timestamp revisions, and session routing.
- [ ] Implement local command routing and verify `npm run test:bridge --prefix client`.

### Task 3: Directory picker and work switching UI

**Files:**
- Modify: `client/scripts/stage-web-dist.ps1`
- Create: `client/scripts/patch-recovered-bundle.mjs`
- Modify: `assets/index-CQbDFu4o.js` only if the recovered bundle must be patched directly

**Interfaces:**
- Menu item `小说目录` opens a panel that shows the selected root and offers the native folder picker.
- Successful selection refreshes the local work list and opens the manifest's last work or the first available work; cancellation retains the current state.
- `切换作品` lists the scanned local works; the existing per-work cloud import entry remains available.

- [ ] Add bundle patch contract checks for the menu label, panel, and picker command.
- [ ] Implement the staged bundle transformation and verify the generated web distribution.

### Task 4: End-to-end verification

**Files:**
- Modify: `client/scripts/stage-web-dist.ps1` only as needed for non-destructive staging.

- [ ] Run bridge tests and stage the web distribution without deleting unrelated generated/user files.
- [ ] Run Tauri checks/build when the installed Rust toolchain can compile the configured Windows target.
- [ ] Review remaining user-facing manuscript cloud-sync text and confirm AI/account controls still route online.
