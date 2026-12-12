# AiWriter Backend

Java 21 + Spring Boot 3.3 + MyBatis-Plus + LangChain4j backend for the AiWriter long-form web-fiction writing workbench.

## Local start

```powershell
docker compose up -d postgres
mvn spring-boot:run
```

- Health: `http://localhost:8081/actuator/health`
- OpenAPI UI: `http://localhost:8081/swagger-ui.html`

The backend implements the PostgreSQL-backed VFS, version snapshots, Skills registry, Chat/Agent streaming contracts, JWT authentication, token rotation, email verification/password reset, quotas, sync, backups, audit records, and admin APIs. Configure real database, RSA, encryption, SMTP, and model-provider secrets before production use.

For local development, the default port is `8081` and email verification is disabled. The local environment template is `.env.local.example`; override with `AIWRITER_PORT` or `AIWRITER_REQUIRE_EMAIL_VERIFICATION` when needed.

## Production start

Use the `prod` profile and provide the variables in `.env.example`:

```powershell
$env:SPRING_PROFILES_ACTIVE = "prod"
mvn spring-boot:run
```

Production disables Swagger/OpenAPI, requires explicit database and cryptographic secrets, and exposes health plus Prometheus endpoints. The versioned API contract is in `docs/openapi.yaml`.

## Release client artifacts

```powershell
cd ..\client
$env:RUSTUP_TOOLCHAIN = "1.98.0-x86_64-pc-windows-msvc"
npm run tauri:build
```

The build produces `client/src-tauri/target/release/bundle/msi/AiWriter_2.2.0_x64_en-US.msi` and `client/src-tauri/target/release/bundle/nsis/AiWriter_2.2.0_x64-setup.exe`.

## Local-first client mode

The recovered desktop UI can run against this control plane with:

```text
http://127.0.0.1:5173/?backend=1
```

In this mode the browser/Tauri bridge keeps the Agent loop, Skills, provider URL, model, and API key on the client. Before a remote custom-provider request, the client sends an empty `POST /api/v1/entitlements/custom-model/access`; prompts, manuscript context, model responses, and provider credentials go directly between the client and the configured provider. The server provides accounts, entitlement checks, synchronization, backups, Skill catalog, and admin APIs.

The static preview without `backend=1` keeps the original recovered mock behavior.
