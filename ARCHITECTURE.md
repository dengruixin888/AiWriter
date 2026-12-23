# AiWriter runtime architecture

`cd client` and `npm run dev` build a private staged copy of the recovered writing UI and serve `web-dist` on loopback, starting at port 4173. `npm run stage:web` builds the same files for Tauri. The repository root contains private configuration and is unsuitable as a document root.

## Local edition

`index.html` loads the Agent runtime and local adapter before `frontend-bridge.js`. The adapter selects native Tauri commands on Windows and IndexedDB in a browser. The bridge routes writing, model, and account commands. The staged editor flushes both panes before archiving. The local edition disables platform billing, built-in inference, regular cloud sync and automatic version requests. Explicit use of an online provider or a catalog can make network requests.

The browser store uses one metadata record per book, separate text records keyed by book and revision, separate session records, and a local backup store. IndexedDB upgrades v1 data in a single transaction. The Windows host manages manuscripts as Markdown and TXT with a sibling `.aiwriter` metadata directory. `book-archive.ts` validates ZIP manifests, checks content digests and restores as new books. Native imports stage files under a unique hidden directory before publication.

Configured providers receive the conversation and relevant local material, including confirmed memories and selected world references. The browser keeps secrets in session storage. The desktop uses Credential Manager. The 12-round Agent loop runs through the bridge. Use `npm run test:local-edition` to exercise the staged entry points.

## Connected services

The Spring Boot service uses PostgreSQL and Flyway. Direct VFS mutations and accepted sync changes share a project cursor and file history. Exports read the same file table. V42 backfills prior sync-only text and records current VFS content missing from the journal. Encrypted server backups require an explicit nonempty file list.

The Vue admin application uses the site root and `/api/v1` on the same origin. Nginx serves Vite assets under `/assets/` and routes deep links to `/index.html`. See [deployment](docs/OVERSEAS_DEPLOYMENT.md) for the TLS overlay, account bootstrap and the opt-in billing contract.

## Runtime validation

Set `AIWRITER_PROFILE_DIR` to an absolute directory to give a desktop process its own library preferences, WebView2 data, and credential namespace. An empty profile starts with no selected library. Leave it unset for the standard desktop profile. The file picker can still select an existing library, so use a separate book directory for testing.

In the connected browser client, edits are queued by project and path with a stable change ID. The next project open or manual upload retries unsent changes. A pull leaves a conflicting local edit pending and preserves incoming text in a separate copy. Explicitly saving the merged document queues a new change. The local free edition continues to use its on-device library and ZIP backups.
