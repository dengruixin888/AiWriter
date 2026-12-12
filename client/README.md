# AiWriter Client Source Layer

The recovered `assets/` bundle is the single writing UI baseline. This folder is the maintainable source layer for the local-first runtime and its Tauri desktop build.

- `src/api-client.ts`: account, entitlement, built-in model proxy, sync, and local Provider registration.
- `src/local-agent.ts`: local ReAct loop with Tool calls and a 12-round cap.
- `src/storage.ts`: storage interfaces; packaged Tauri builds use Windows Credential Manager for secrets and the bridge persists project caches under the Tauri app data directory, with browser storage as a preview fallback.
- `src/contracts.ts`: stable UI/Agent contracts.

The current browser `frontend-bridge.js` is a compatibility adapter around these contracts and is included in the packaged build so the recovered UI keeps its original pixel-level styles and DOM behavior.

## Tauri shell

`src-tauri/` is the only desktop shell for the writing UI. Its `frontendDist` points at `web-dist`, generated from the root `index.html`, `assets/`, `logos/`, and bridge files by `scripts/stage-web-dist.ps1`. Build with `RUSTUP_TOOLCHAIN=1.99.1-x86_64-pc-windows-msvc` so the executable and browser preview use the same current resources. The admin console is a separate Vue app under `../admin-console` and is not part of the desktop window.
