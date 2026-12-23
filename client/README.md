# AiWriter Client Source Layer

The recovered `assets/` bundle is the single writing UI baseline. This folder is the maintainable source layer for the local-first runtime and its Tauri desktop build.

- `src/api-client.ts`: account, entitlement, built-in model proxy, sync, and local Provider registration.
- `src/local-agent.ts`: local ReAct loop with Tool calls and a 12-round cap.
- `src/storage.ts`: storage interfaces; packaged Tauri builds use Windows Credential Manager for secrets and store manuscripts in the selected library. Browser preview uses tab-scoped credentials and the versioned IndexedDB store in `src/preview-library.ts`.
- `src/contracts.ts`: stable UI/Agent contracts.

The current browser `frontend-bridge.js` is a compatibility adapter around these contracts and is included in the packaged build so the recovered UI keeps its original pixel-level styles and DOM behavior.

## Tauri shell

`src-tauri/` is the only desktop shell for the writing UI. Its `frontendDist` points at `web-dist`, generated from the root `index.html`, `assets/`, `logos/`, and bridge files by `scripts/local-web.mjs`. Build with `RUSTUP_TOOLCHAIN=1.99.1-x86_64-pc-windows-msvc` so the executable and browser preview use the same current resources. The admin console is a separate Vue app under `../admin-console` and is not part of the desktop window.

The connected writing preview starts with `npm run dev:connected` at `http://127.0.0.1:4174/`. Its account settings offer “会员与积分” and “我的订单”, opening the cloud account pages at `https://writer.aixoai.com/purchase` and `https://writer.aixoai.com/orders`. The account website handles its own login. Links never carry the writing client’s credentials. The default local edition omits these entries. This navigation does not enable payment sales or restore the retired embedded checkout.

After `npm run stage:web` and `npm run stage:connected`, run `npm run test:payment-entries` to check generated bundle syntax, account rerenders, destinations, credential isolation, and local edition behavior. Both staging commands also reject invalid JavaScript before copying the output.
