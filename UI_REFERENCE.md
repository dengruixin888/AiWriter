# AiWriter UI reverse-engineering reference

This folder contains a local, static reconstruction of the AiWriter 2.2.0
frontend extracted from the supplied `AiWriter.exe`. It is intended as a design
and architecture reference for a separate AI writing application.

## Evidence

- Input: `E:\AiWriter\AiWriter.exe`
- Product version: `2.2.0`
- SHA-256: `04a4bdc2b73b4414f63d3b9737f6a99b34877aee51f573282da95080d60b681c`
- PE: x64 GUI executable, no .NET CLI directory
- Native host: Tauri 2.11.3 + Rust
- Renderer: WebView2, `http://tauri.localhost/`
- Frontend: React bundle with TipTap/ProseMirror and Markdown support
- Runtime application id: `com.mochang.mzai`

The recovered frontend resources are in `assets/`. They came from the
application's embedded Brotli resources and the WebView cache; they are not the
original TypeScript/React project. Minified names and generated chunk names are
preserved where useful for traceability.

## Recovered module map

| Chunk | Observed responsibility |
| --- | --- |
| `index-CQbDFu4o.js` | Main React app, global state, shell layout, book/session lifecycle, provider catalog, Tauri calls |
| `EditorPane-c3lmYS_g.js` | Desktop/mobile editor pane, editor toolbar, inline AI actions, draft/save status |
| `bookTaskAgent-DT5sMwSG.js` | Book-level AI task orchestration and long-running task flows |
| `assistIntent-DrES0J-K.js` | Inline assistant intents, review/refine workflows and result actions |
| `SkillPlaza-D5KHCVkU.js` | Skill Plaza discovery, detail, rating and install flows |
| `MobilePlaza-DFLLU1jd.js` | Mobile skill/library surface |
| `MobileReader-C8z-pffB.js` | Mobile reader mode |
| `tiptap-BTSSCbLf.js` | TipTap/ProseMirror editor dependencies |
| `markdown-DhxcOGhS.js` | Markdown parsing/rendering and clipboard conversion |
| `window-DOq6BIPo.js` | Tauri window helpers and system-bar behavior |
| `index-BTWymUla.css` | Global design tokens, shell layout, chat, library, cards and dialogs |
| `EditorPane-DPMdx5Rm.css` | Editor-specific layout and typography |

## Shell layout

The desktop shell is a three-column workbench:

```text
┌──────────────────────────────────────────────────────────────────────────┐
│  AiWriter                         layout / settings / collapse controls     │ 50px
├───────────────┬──────────────────────────────────────┬────────────────────┤
│ session rail  │ chat / task stream / editor surface  │ book tree + actions │
│ ~284px        │ max content width ~960px             │ ~264px              │
└───────────────┴──────────────────────────────────────┴────────────────────┘
```

Observed shell state includes `leftCollapsed`, `rightCollapsed`, `wLeft`,
`wRight`, `centerView`, `focusMode`, `chatWidth`, `treeOpen`, `openGroup` and
`openName`. Both sidebars have draggable resizers and a reset-layout action.
Focus mode hides or inactivates the side rails instead of navigating away.

The mobile shell is a separate composition, not a scaled desktop grid. It uses
bottom sheets, a mobile reader, a mobile library/plaza and an explicit return
path to the library.

## Product model

The persisted model is book-first:

```text
Book
  id, title, genre, pov, status, cover, wordCount, chapterCount
  style profile, preferences, primary skill, support skills
  sessions[]
  files[] / folders[] / chapter materials[]

Session
  id, bookId, title, preview, messageCount, updatedAt
  messages[]

Skill
  id, name, description, promptTemplate, kind, source, enabled
  usageMode: primary | support | standalone
  origin: official | user | imported | decompose

LibraryMutation
  plan, warnings, transactionId, status, undo/recovery metadata
```

The embedded SQL reveals tables for `books`, `sessions`, `messages`, `skills`,
`library_mutations`, `library_corrections` and `settings`. A mutation plan is
reviewed before applying changes and supports undo/recovery.

## Main workflows

### Book setup and outlining

`startBookSetup -> applyBookSetup -> generateFirstOutline -> planFirstVolume /
generateNextOutline`.

The setup flow captures title, genre, POV, audience/platform, prose, dialogue,
emotion, pacing and style preferences. It offers a review step before saving
the generated setup and outline.

### Writing and editor assistance

The editor exposes file open/save, snapshot/discard, version history, file and
folder CRUD, AI flags, sentence splitting, inline AI and humanize controls.
Observed actions include `reviseEditorFile`, `condenseChapter`,
`runNextChapter`, `runBatchChapters`, `runChapterHistory`,
`saveEditorDocument`, `restoreFileVersion` and `rollbackChapterAssets`.

### Chat and task stream

The center surface is a chat/task stream rather than a generic chat window. It
tracks `streaming`, reasoning, web-search status, progress phase, task runs,
message focus and composer state. Tool/task results have their own toolbar,
foldable thought blocks, status steps, artifact cards and next-step actions.

### Story-aware tools

The bundle contains actions for story bible and materials, scene planning and
assembly, arc planning, character/relationship graphing, manuscript import,
publication copy, style distillation, chapter audits and library search.

Useful observed command families:

```text
library_audit, library_intake, apply_library_mutation_plan, undo_library_mutation
outline, blueprint, lead_workshop, body, short_body
scene_plan, assemble_scenes, gen_scene_text, revise_scene, apply_scene_revision
setting_extract, setting_coach, writer's_block_rescue
opening_review, pacing_review, consistency_review, dialogue_polish, scene_enhance
return_briefing, blurb, manuscript import/review, publication copy
```

### Model configuration

The frontend has a direct model catalog and API-key/channel management. It
supports official and custom channels, model refresh, active-model selection,
reasoning modes and optional web search. Observed provider colors/logos include
DeepSeek, GLM/Zhipu, Kimi, Qwen, SiliconFlow, Volcengine, MiniMax, Gemini and
custom/OpenAI-compatible channels.

## Design tokens recovered from CSS

The default desktop theme is deliberately quiet: white surfaces, near-black
text, blue primary actions, small neutral borders, and a restrained semantic
accent system for skills/files/plans/tools/results. Core dimensions:

```text
font UI: "MiSans", "HarmonyOS Sans SC", "Noto Sans CJK SC", "Roboto", system-ui
header: 50px
left rail: 284px
right rail: 264px
center max width: 960px
chat header: 56px
small button radius: 6px
button radius: 8px
card radius: 10px / 12px
dock radius: 16px
fast / medium / slow: .12s / .2s / .32s
```

The main palette is captured in `reference/aiwriter-tokens.css`. It is a useful
starting point, not a requirement to copy the brand exactly.

## What to copy into a new AI writing app

1. Use the three-column workbench as the default desktop composition.
2. Keep the editor central and make the AI stream contextual to the selected
   book/file; avoid a detached chatbot that loses document context.
3. Treat books, files, sessions, skills and materials as first-class entities.
4. Put destructive or bulk AI changes behind a review/preview card with a
   version-history fallback.
5. Make long-running AI work visible with phase, progress, stop and recovery
   states.
6. Use small semantic badges for references, files, plans, tools and generated
   content instead of large decorative cards.
7. Provide a focus mode and a genuinely separate mobile composition.
8. Keep provider/channel configuration in settings, not in the writing canvas.

## Boundary and limitations

- The original Rust backend remains compiled native code. Its source-level
  module names were partially recovered from embedded Rust strings, but the
  original Rust source, comments and Cargo project were not present.
- The recovered JavaScript is generated/minified and includes third-party
  dependencies. Use it to trace behavior and data contracts, then implement a
  clean independent version.
- A static browser preview of `index.html` will not provide Tauri commands,
  filesystem persistence, updater state or native window APIs. Those require
  mocks or a new backend.
