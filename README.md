# code-style

My personal code style, packaged for reuse.

This monorepo holds the formatter and linter configurations I use across my projects,
published as installable packages so every project I work on can share the same baseline.

## Packages

- [`@kazukit/oxfmt-config`](./packages/oxfmt-config) — Shared [oxfmt](https://oxc.rs/docs/guide/usage/formatter) configuration
- [`@kazukit/oxlint-config`](./packages/oxlint-config) — Shared [oxlint](https://github.com/oxc-project/oxc) configuration
- [`@kazukit/oxlint-plugin-neverthrow`](./packages/oxlint-plugin-neverthrow) — oxlint plugin for [neverthrow](https://github.com/supermacro/neverthrow)
- [`@kazukit/oxlint-plugin-testing`](./packages/oxlint-plugin-testing) — oxlint plugin for test code
- [`@kazukit/oxlint-typescript`](./packages/oxlint-typescript) — Shared TypeScript type services for oxlint JS plugins
- [`@kazukit/oxlint-plugin-type-aware`](./packages/oxlint-plugin-type-aware) — Type-aware oxlint plugin for TypeScript

## Docs

- [Releasing](./docs/release.md) — how changes reach npm
