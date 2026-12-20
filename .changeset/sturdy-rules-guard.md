---
"@kazukit/oxlint-config": minor
---

Add rules that catch bugs and misleading code, and fix presets that did not take
full effect. Code that passed before may now report errors.

- `base` reports the oxlint `correctness` category as errors instead of warnings,
  so violations fail the lint run. In test files, the `vitest` preset keeps
  `vitest/no-disabled-tests` and `vitest/warn-todo` as warnings.
- `base` enables 29 more rules, such as `array-callback-return`,
  `no-fallthrough`, `preserve-caught-error`, and `typescript/ban-ts-comment`.
- `base` drops `no-eq-null`, which reported the same code as `eqeqeq`.
- `vitest` enables `vitest/no-duplicate-hooks` and `vitest/no-identical-title`.
- `bun` also bans `node:` subpath imports such as `node:fs/promises`.
- `node` and `bun` set `env` and `globals` through `overrides`, because oxlint
  does not inherit them through `extends`.
