# Hierarchical Local File Tree Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show each local work's real directory hierarchy in the desktop file tree and support creating, renaming, and deleting directories.

**Architecture:** Keep the aggregate-root/work-on-disk layout and stable manifest IDs. Add a recursive Tauri tree snapshot that includes empty directories, and route directory mutations through the bridge to validated filesystem commands. Adapt the recovered desktop bundle to render nested directory nodes and keep file operations addressed by complete relative paths.

**Tech Stack:** Rust, Tauri 2, JavaScript bridge, recovered React bundle, Node contract tests.

**Spec:** Follow-up to `docs/superpowers/plans/2026-10-18-local-novel-library.md`. The user now wants actual nested folders rather than a flat list. Directory operations are required. The selected aggregate root still contains one work per immediate child directory; each work displays nested directories and `.md`/`.txt` file leaves. Deleting a directory moves it under the aggregate root's `.aiwriter/trash` area, matching work deletion's retained-copy behavior.

## Global Constraints

- Preserve existing work IDs, aggregate-root selection, and on-disk file locations.
- Continue excluding hidden paths, `.aiwriter`, and symlinks from the visible work tree.
- File leaf operations continue to use the complete path relative to the active work.
- Directory paths are relative to the active work; creating a child directly under the work root is allowed, but the work root cannot be renamed or deleted.
- Directory rename must reject collisions and moves into the source directory; delete returns a trash-entry ID, retains the directory under `.aiwriter/trash`, and supports restore/clear with the existing 30-day UI contract.
- Browser preview and cloud project behavior remain unchanged.

## Review Focus

- Empty nested directories must remain visible after creation and app restart; test empty-directory snapshots.
- Traversal, hidden paths, and symlink parents must not escape or mutate the active work; test every directory command.
- A directory rename/delete must not discard a concurrent or unrelated tree item; test collisions, descendant moves, and trash destinations.
- Refresh after mutation must preserve current work and use updated relative paths; test bridge routing and UI refresh contract.
- Existing file read/write revision checks must still work for nested leaves; retain nested path and external-edit conflict tests.

---

### Task 1: Recursive filesystem tree and directory commands

**Files:**
- Modify: `client/src-tauri/src/commands.rs`
- Modify: `client/src-tauri/src/lib.rs`

**Interfaces:**
- Add `LibraryTreeNode { name, path, kind, revision, size, children }`, with `name` as the basename, `path` as the full work-relative path, and `kind` equal to `directory` or `file`; directory nodes have children and file nodes carry their revision and size.
- Add `local_library_tree(book_id) -> Result<Vec<LibraryTreeNode>, String>`; returned paths are work-relative and empty visible directories are included.
- Add `local_library_create_folder(book_id, path)`, `local_library_rename_folder(book_id, from, to)`, and `local_library_delete_folder(book_id, path)` Tauri commands. Rename and delete use complete work-relative paths; delete returns the retained entry ID.
- Add `local_library_list_trash(book_id)`, `local_library_restore_trash(book_id, id)`, and `local_library_clear_trash(book_id)` to satisfy the existing undo and recycle-bin UI; expire entries after 30 days.
- Reject empty source/target paths for rename/delete, invalid/hidden paths, symlink traversal, missing parents, collisions, and moving a directory into itself. Creating a top-level directory under the work root is valid. Move deleted directories into a unique path under aggregate-root `.aiwriter/trash`.

- [ ] Add failing Rust tests for recursive snapshots with empty folders, nested create/rename/delete, trash listing/restore/clear/expiry, path traversal, symlink traversal, collisions, root rejection, and descendant moves.
- [ ] Run focused Rust tests and confirm the new contracts fail before implementation.
- [ ] Implement recursive node collection and validated directory operations; register each command in `lib.rs`.
- [ ] Run `cargo test` from `client/src-tauri` and confirm existing file path/conflict tests still pass.

### Task 2: Bridge contracts

**Files:**
- Modify: `frontend-bridge.js`
- Modify: `client/scripts/test-frontend-bridge.mjs`

**Interfaces:**
- Route desktop `scan_tree` to `local_library_tree` and return an ordered list of the synthetic work-root group plus one group per real directory. Preserve `key`, `label`, `dir`, `icon`, `system`, and direct-child `files`; add `parentDir`, `depth`, and `isLibraryRoot` for rendering and mutation scope.
- File leaves use basenames within their actual parent group; the group path plus basename remains the full relative path. The separate Agent file-list contract continues using complete paths.
- Handle `create_folder({ bookId, name })`, `rename_folder({ bookId, from, to })`, and `delete_folder({ bookId, name })` by invoking the corresponding Tauri commands; paths are complete work-relative paths and deletion returns the trash-entry ID.
- Route existing `list_trash`, `restore_trash`, and `clear_trash` calls to local Tauri commands.
- On rename/delete, invalidate cached local revisions for affected paths; file read/write commands keep using the full relative path.
- Leave browser fallback and cloud file operations unchanged.

- [ ] Extend the bridge mock to represent recursive nodes and record directory commands.
- [ ] Add assertions for the synthetic root, nested/empty directory groups, all mutation and trash routes, and no cloud API calls in desktop mode.
- [ ] Run `npm run test:bridge --prefix client` and confirm it fails on the unimplemented routes first.
- [ ] Implement the bridge mapping and run the bridge suite again.

### Task 3: Nested desktop tree UI

**Files:**
- Modify: `client/scripts/patch-recovered-bundle.mjs`
- Modify: `client/scripts/check-user-frontend.mjs`
- Modify: `assets/index-CQbDFu4o.js` only as the patch script's source artifact requires

**Interfaces:**
- Render groups by `parentDir` and `depth` with indent and expand/collapse controls; render files as leaves in their actual parent group using the basename while preserving complete paths through `group + name`.
- Add directory actions for create child, rename, and delete. Create uses the selected directory as parent; rename/delete pass complete paths. Confirm deletion before invoking the retained-copy operation.
- Refresh the tree after each successful mutation without switching the active work; preserve expanded paths that still exist.
- Preserve incumbent tree styling, icon conventions, keyboard access, and file editor behavior.

- [ ] Add staged-bundle checks for recursive rendering, all three directory commands, accessible expand/collapse controls, and the deletion confirmation.
- [ ] Extend the deterministic bundle patch and keep it idempotent on both the source asset and staged asset.
- [ ] Run `npm run stage:web --prefix client` and `npm run check:user-frontend --prefix client`; confirm the staged desktop bundle contains the tree and mutation contracts.

### Task 4: End-to-end verification

**Files:**
- Modify only files listed in Tasks 1-3.

- [ ] Run Rust tests and bridge/frontend contract tests together.
- [ ] Inspect the diff for unrelated generated-file changes; retain only the intended source asset and staged outputs.
- [ ] Run the configured Tauri check/build if the Windows target toolchain is available.
- [ ] Manually verify a nested file can be opened/saved, a directory can be created/renamed/deleted, deletion is retained in trash, and the tree refreshes without losing the active work.
