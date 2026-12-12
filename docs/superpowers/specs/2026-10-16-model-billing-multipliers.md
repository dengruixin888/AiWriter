# Model Billing Multipliers Design

**Goal:** Allow AiWriter operators to configure per-model usage multipliers and charge subscription quota in transparent, auditable creation points.

## Scope

- Apply multipliers to built-in model proxy requests selected from the project's bound model or configured default model.
- Keep raw input/output token usage for diagnostics and add charged-point fields for quota enforcement.
- Expose model billing rules and plan point quotas in the existing admin subscription page.
- Preserve the legacy `monthly_token_limit` behavior as a fallback for plans that have no point quota configured.

## Billing Rules

```text
input_cost = input_tokens * model_input_price_per_million / baseline_input_price_per_million
output_cost = output_tokens * model_output_price_per_million / baseline_output_price_per_million
charged_points = ceil(((input_cost + output_cost) / 1_000_000) * multiplier * conversion_multiplier)
```

Model prices and baseline prices are per million tokens in the same currency. Missing model prices use their respective baseline price. The multiplier is stored per exact model key, normalized to lowercase. Missing rules use `1.0000`. Multipliers must be within `0.01..100.0000`; the conversion multiplier defaults to `100`. Failed requests settle the tokens actually produced; no output produces zero output charge while preserving the recorded input reservation. Price and multiplier values are snapshotted when a request reserves points.

Plan point quota is monthly and remains the enforcement limit for point-based usage.

## Admin Contract

- `GET /api/v1/admin/model-billing` returns `{ items: [{ modelKey, displayName, tier, multiplier, enabled, updatedAt }] }`.
- `PUT /api/v1/admin/model-billing/{modelKey}` accepts `{ displayName, tier, multiplier, enabled }` and returns the saved rule.
- Admin plan reads/writes include `monthly_quota_points`.

## Non-Goals

- No automatic provider procurement-price synchronization.
- No changes to payment provider settlement or refund behavior.
- No rewrite of the legacy `/payment/*` user purchase pages in this increment.
