# 双文件分栏编辑 Implementation Plan

**Goal:** Implement the user-approved two-pane editing workflow and deliver Windows release artifacts.

**Architecture:** Keep the recovered React/TipTap editor and give each instance a pane-bound store facade. A typed workspace controller owns document revisions, saves, tabs, focus and per-book restoration; the existing application store exposes the active pane for compatibility.

**Tech Stack:** TypeScript, existing React/TipTap bundles, esbuild, Tauri 2.

**Spec:** User-approved plan in this conversation, 2026-11-15.

## Constraints and review focus

- Left/right panes, initial empty right pane, 600ms autosave, 20 tabs per pane, 640px compact breakpoint.
- Pending reads and writes keep their original pane/document identity, including IME composition and rapid navigation.
- Failed saves or version conflicts preserve the document and block destructive navigation.
- Existing AI review, search, formatting and undo remain bound to the originating editor.
- Renames/deletes and per-book restoration must update both panes without reviving deleted files.
- Browser and native-window exit must protect pending edits.

## Tasks

- [x] Add `client/src/editor-workspace.ts`: pane store facades, per-document revisions and save queues, duplicate routing, tabs, restoration, navigation guards and file mutation reconciliation. Test using delayed/failing read/write fixtures.
- [x] Add `client/src/editor-workspace-view.ts` and CSS: split controls, active borders, pointer/keyboard resizing and compact switching. Adapt the recovered editor through an idempotent integration script, retaining the incumbent React runtime.
- [x] Wire the workspace build and integration into web staging. Run TypeScript checks, bridge checks and isolated workspace tests.
- [x] Verify actual browser interactions with two documents, independent undo, save failures, restoration, resizing and narrow layout. Rebuild EXE/NSIS artifacts and verify SHA-256.

Execution is already requested by the user; implement directly in this session.

## Validation results

- `npm run build:release` completed successfully, including TypeScript, 11 workspace regression groups, bridge contracts and staged frontend checks.
- Browser verification used an isolated local preview with synthetic documents: pane selection/file-tree routing, independent editing/autosave/undo/scroll, duplicate ownership, search, tabs, pointer and keyboard resizing, compact switching, merge/reopen and reload restoration all passed.
- The explicit `mobile=1` preview retained desktop split metadata and showed the active document through the mobile reader. A smaller desktop viewport correctly used compact pane switching.
- The AI editor/review modules use pane-bound store facades and scoped portals. Stale document writes were tested with fixtures; real model generation was not invoked.
- Mechanical UI detector returned no findings. Screenshots: `output/playwright/split-editor-desktop.png` and `output/playwright/split-editor-narrow.png`.
- Windows release artifacts: `client/release/AiWriter.exe` (5.37 MiB) and `client/release/AiWriter_2.2.0_x64-setup.exe` (2.77 MiB), version 2.2.0. Both SHA-256 files were independently verified with Node crypto.
- EXE SHA-256: `2395B31F59B7B2B759A5EE2DA8FF0D38C0C3EFCF712FB7691E0E428A7A187353`.
- Installer SHA-256: `573008170717DC3793A5EB3A0DDE6BBF094D1B96A6A5E483BE6E18118AB5D440`.
- The running `client/AiWriter.exe` was preserved; the new standalone executable is in `client/release/AiWriter.exe`. The new native window was not launched against the user's active application profile.

## Follow-up: single-row editor header

- Removed the separate workspace heading and its row. Split/merge controls now render at the end of the existing editor action bar; the filename and action group share one row, with the action group aligned to the right.
- Compact-pane switching remains in the same action bar. Narrow panes use the existing icon treatment while retaining accessible names and tooltips.
- TypeScript, bridge contracts and frontend staging checks passed. Browser geometry checks verified no extra header row, matching button centerlines, right alignment and compact-pane switching. The UI detector reported no findings.
- Rebuilt Windows artifacts: `client/AiWriter.exe`, `client/release/AiWriter-toolbar.exe` and `client/release/AiWriter_2.2.0_x64-setup.exe`, with verified SHA-256 sidecars. The running `client/release/AiWriter.exe` was preserved.
- Updated preview: `output/playwright/editor-toolbar-detail.png`.

## Follow-up: file-tree routing after selecting the right pane

- Reproduced a file-tree open switching back to the left pane when the requested file remained in its historical tabs. The ownership lookup treated every tab as an active document.
- Restricted duplicate routing to the displayed document and pending reads. Historical tabs transfer to the selected pane only after saving and reading succeed; failed navigation retains the original tabs and drafts.
- Added regressions for transfers in both directions through `openFile` / `openFileByName`, closing transferred tabs, failed saves and failed reads. All 14 workspace regression groups, TypeScript, bridge contracts and staged frontend checks passed.
- Browser clicks verified empty-right-pane routing, transfers in both directions and focus on a document already displayed in the other pane. Screenshot: `output/playwright/split-editor-routing-fixed.png`.
- Rebuilt `client/release/AiWriter.exe` and `client/release/AiWriter_2.2.0_x64-setup.exe`. The running `client/AiWriter.exe` remains the previous binary; launch the new release executable after saving and closing the current client.
