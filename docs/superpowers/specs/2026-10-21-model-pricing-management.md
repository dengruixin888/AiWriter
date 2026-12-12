# Model Pricing Management

## Goal

Keep the admin model list synchronized with available model channels, expose official per-model input/output prices and decimal multipliers there, and calculate WriterX point charges from model prices relative to configurable baseline prices.

## Requirements

- Pin the configured selected/default model to the top of the model management list.
- Build the admin model list from currently discoverable models and omit stale billing-only rows that no enabled provider or active account pool currently supplies.
- Store each model's official input and output price per million tokens, plus a decimal model multiplier.
- Provide global baseline input/output prices per million tokens and a conversion multiplier, defaulting to `100`.
- Normalize model prices against the corresponding baseline prices before converting token usage to points:

  ```text
  points = ceil(((inputTokens * modelInputPrice / baselineInputPrice
                 + outputTokens * modelOutputPrice / baselineOutputPrice) / 1,000,000)
                 * modelMultiplier * conversionMultiplier)
  ```

- A configured provider price and its baseline must use the same currency and price unit. Missing model prices use the corresponding baseline price, producing a 1:1 price ratio until configured.
- Snapshot all prices, baseline prices, model multiplier, and conversion multiplier when reserving a model request so admin edits cannot change an in-flight charge.
- Keep monthly quota accounting inclusive of both legacy and new price-based billing records.
- Remove the duplicate “模型倍率” section from “订阅与套餐”; manage model multipliers only in the model list.

## Scope

The implementation covers the WriterX backend model catalog and point-billing path, the admin-console model management view/API, translations, database migration, and removal of the duplicate subscription-page section. Direct user-key provider calls remain outside WriterX point billing.

