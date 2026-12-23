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

## Storage and deployment

V41 restores the optional billing tables. V42 unifies the file view and project sync journal. V43 adds scoped admin roles, task assignments and approval requests. V44 adds community versions, support threads, model pricing and the points ledger.

V45 adds encrypted payment channels, versioned order snapshots, durable payment and refund results, and transactional entitlement delivery. Checkout remains disabled by default. See [payment migration](../docs/PAYMENT_MODULE_MIGRATION.md) for supported channels, API routes, configuration and recovery limits.

Run `mvn test` with Docker available, or set `AIWRITER_TEST_DB_URL` to a disposable empty PostgreSQL database on `127.0.0.1` and `AIWRITER_TEST_DB_PASSWORD` for its `aiwriter` user. The migration test checks fresh installation and upgrades, then starts a loopback HTTP server to verify authenticated user and staff workflows against the migrated database. Check that `DatabaseMigrationIntegrationTest` ran without skips. It skips when neither database option is available.

Production requires application secrets, a working mail configuration for verification, and an explicitly verified first administrator. See [deployment](../docs/OVERSEAS_DEPLOYMENT.md) before upgrading an older database. Build the Windows NSIS installer from `../client` using `npm run tauri:build` with the pinned Rust toolchain.
