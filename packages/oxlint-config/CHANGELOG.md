# @kazukit/oxlint-config

## 0.1.0

### Minor Changes

- 7298dd8: Add rules that catch bugs and misleading code, and fix presets that did not take
  full effect. Code that passed before may now report errors.

  - `base` reports the oxlint `correctness` category as errors instead of warnings,
    so violations fail the lint run. In test files, the `vitest` preset keeps
    `vitest/no-disabled-tests` and `vitest/warn-todo` as warnings.
  - `base` turns on type-aware linting. Install `oxlint-tsgolint`, a new required
    peer dependency, or set `options.typeAware` to `false` in your root config.
    Until now, type-aware rules such as `typescript/no-misused-promises` were
    silently skipped.
  - `base` enables 30 more rules, such as `array-callback-return`,
    `no-fallthrough`, `preserve-caught-error`, and
    `typescript/no-non-null-assertion`.
  - `base` drops `no-eq-null`, which reported the same code as `eqeqeq`.
  - `vitest` enables `vitest/no-duplicate-hooks` and `vitest/no-identical-title`.
  - `vitest` replaces `vitest/prefer-to-be-truthy` and `vitest/prefer-to-be-falsy`
    with `vitest/prefer-strict-boolean-matchers`, so tests use `toBe(true)` instead
    of `toBeTruthy()`, which also passes for values such as `1`.
  - `bun` also bans `node:` subpath imports such as `node:fs/promises`.
  - `node` and `bun` set `env` and `globals` through `overrides`, because oxlint
    does not inherit them through `extends`.

### Patch Changes

- 7d389d4: Remove `es2024: true` from the `env` of the `node` and `bun` presets. It had no
  effect: oxlint already treats newer ECMAScript globals as defined, so lint
  results do not change.

## 0.0.3

### Patch Changes

- bf55dba: Drop the `typescript` peer dependency and widen the remaining peer ranges.

  The published artifacts are compiled ESM plus structural `.d.ts` files, so
  neither package has any runtime or type-level dependency on the `typescript`
  package itself. Requiring it as a peer only forced an install constraint on
  consumers for no benefit.

  `@kazukit/oxfmt-config` now also accepts `oxfmt@^0.62.0`.

  `engines.node` moves to `>=24.19.0`, matching the Node.js version this
  repository builds and tests against.

## 0.0.2

### Patch Changes

- 409846c: Publish compiled JavaScript and type declarations instead of raw `.ts`
  sources. Previously `main` / `exports` pointed at `./index.ts`, which made
  the packages unusable from Node.js consumers because Node's type stripping
  is unsupported inside `node_modules` (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`).
  Each package now emits to `dist/` via `tsc` on `prepack` and exposes
  `dist/index.js` + `dist/index.d.ts`.

## 0.0.1

### Patch Changes

- 4962585: initial release
