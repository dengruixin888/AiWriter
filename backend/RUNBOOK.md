# AiWriter Production Runbook

## Required configuration

Run the service with the `prod` Spring profile and provide every variable in `.env.example`. The prod validator intentionally fails startup when database, RSA, or encryption values are missing. SMTP variables are required when email verification is enabled.

## Database operations

```powershell
./ops/backup.ps1
./ops/restore.ps1 -File ./backups/aiwriter-YYYYMMDD-HHMMSS.dump -Database aiwriter
```

Keep encrypted off-host copies of the dumps. Test a restore monthly in a separate PostgreSQL instance.

## Health checks

- `/actuator/health` is the liveness/readiness check.
- `/actuator/health/liveness` and `/actuator/health/readiness` are safe probe endpoints for the process manager.
- `/actuator/metrics` is for internal monitoring only.
- `/actuator/prometheus` is protected by the application security chain; configure the scrape credential or network policy.
- `/v3/api-docs` and Swagger should be disabled or access-restricted in a public deployment.
- Load `ops/prometheus-rules.yml` into the monitoring system and bind the scrape job name to `aiwriter-backend`.

## Smoke verification

With a temporary RSA key pair and a test database, verify:

```text
GET /actuator/health -> 200, status UP
GET /actuator/health/liveness -> 200
GET /swagger-ui/index.html -> 404 in prod
GET /v3/api-docs -> 404 in prod
```

## Client startup diagnostics

If the client reports `LOCAL_DATA_FAILED` at the `library` stage, verify that the packaged Tauri build has `app.withGlobalTauri: true`. The bridge must activate automatically in the packaged exe; `?backend=1` is only for browser preview. The current bridge also clears expired account tokens and opens an empty local library instead of blocking startup.

## Incident controls

- Revoke a device from `/api/v1/devices/{deviceId}`.
- Rotate JWT RSA keys by replacing both configured key variables and restarting all instances together.
- Rotate `AIWRITER_ENCRYPTION_KEY` only with an explicit data re-encryption migration.
- Use the admin overview and database `audit_log`/`llm_usage_record` tables for investigation.

## Billing integration

Create orders through `/api/v1/billing/orders` with an `Idempotency-Key`. Configure the payment provider to POST signed JSON events to `/api/v1/billing/webhooks/{provider}` using `X-Provider-Signature: sha256=<HMAC-SHA256>`. The event payload must contain `eventId`, `orderId`, and `status` (`PAID`, `FAILED`, `CANCELLED`, or `REFUNDED`). Duplicate provider events are idempotent.
