# Release Security Checklist

- [x] `prod` profile and explicit secret validation are implemented.
- [x] No development DB password or fallback encryption key is accepted by the `prod` validator; inject deployment variables from a secret manager.
- [x] RSA JWT key pair and billing webhook secret are required by the `prod` validator; inject them from a secret manager.
- [x] API provider keys are encrypted at rest and never logged.
- [x] Swagger/OpenAPI is disabled by default in `prod`.
- [x] Backup restore has been tested on a separate PostgreSQL database with the version-11 schema.
- [x] Rate limits and monthly quotas have explicit plan-backed defaults.
- [x] Account lockout, email verification, password reset, and refresh-token rotation are enabled.
- [x] Device count limits are enforced per plan.
- [x] Client API keys use Windows Credential Manager in packaged Tauri builds.
- [x] Sync conflicts are materialized locally and never silently overwrite local content.
- [x] Error responses do not expose SQL, provider keys, prompts, or stack traces.
- [x] Prometheus health, HTTP 5xx, and model-upstream alert rules are versioned in `ops/prometheus-rules.yml`.
