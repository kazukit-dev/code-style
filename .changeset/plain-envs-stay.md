---
"@kazukit/oxlint-config": patch
---

Remove `es2024: true` from the `env` of the `node` and `bun` presets. It had no
effect: oxlint already treats newer ECMAScript globals as defined, so lint
results do not change.
