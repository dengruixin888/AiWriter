# AiWriter Local-First Architecture

## Runtime split

- `AiWriter.exe`: React/Tauri UI, local Agent ReAct loop, local file cache, local Skill registry, direct custom-provider calls, and sync queue.
- `backend/`: Spring Boot control plane for accounts, subscriptions, custom-service entitlement checks, sync, backup, Skill catalog, and admin APIs. Model prompts, manuscript context, and provider API keys stay on the desktop and are sent directly to the user-configured provider.
- `admin-console/`: the single admin console for the current API. The Skill Plaza is served at `http://127.0.0.1:5174/admin/plugins` and the Prompt Plaza at `http://127.0.0.1:5174/admin/prompts`.

## Modes

1. Custom service: client stores `baseUrl`, model, and API key locally; before remote calls it posts an empty request to `/api/v1/entitlements/custom-model/access`, then sends model requests directly to the configured OpenAI-compatible service.
2. Local model: client can target an Ollama/llama.cpp OpenAI-compatible endpoint on localhost without a remote entitlement request.

## Local-first data flow

File edits are written to the client cache first. The sync bridge sends changes to `/api/v1/projects/{projectId}/sync/push` and reads remote changes through `/sync/pull`. A server revision conflict stays local and can be materialized as a `.conflict-<device>.md` copy by the client.

## Local development

```powershell
cd backend
docker compose up -d postgres
mvn spring-boot:run

# writing UI preview
cd ..
python -m http.server 4173 --directory .
```

Open `http://127.0.0.1:4173/` for the writing UI, `http://127.0.0.1:5174/admin/plugins` for the Skill Plaza, and `http://127.0.0.1:5174/admin/prompts` for the Prompt Plaza.
The desktop app is built only from `client/web-dist` via `client/src-tauri/`.
