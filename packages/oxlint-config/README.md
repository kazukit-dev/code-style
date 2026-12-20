# @kazukit/oxlint-config

Shared [oxlint](https://github.com/oxc-project/oxc) configuration.

## Install

```bash
pnpm add -D @kazukit/oxlint-config oxlint
```

## Usage

Create `oxlint.config.ts` at your project root and compose the presets you need.

```ts
// oxlint.config.ts
import { base, node, vitest } from "@kazukit/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [base, node, vitest],
});
```

## Presets

- `base` — Common rules across `import`, `typescript`, `eslint`, `unicorn`, `oxc` plugins. Reports the oxlint `correctness` category as errors
- `node` — Node.js environment with `unicorn/prefer-node-protocol`
- `bun` — Bun environment that bans `node:*` imports in favor of Bun native APIs
- `vitest` — Test-file overrides for `*.{spec,test}.{js,jsx,ts,tsx}` enabling `promise` and `vitest` plugin rules

Pick one runtime preset (`node` or `bun`) and add `vitest` if your project uses Vitest.

## Type-aware rules

`base` includes rules that need type information, such as
`typescript/no-misused-promises` and `typescript/no-deprecated`. oxlint skips them
silently unless type-aware linting is enabled. To run them, install `oxlint-tsgolint`
and set `options.typeAware` in your root config:

```bash
pnpm add -D oxlint-tsgolint
```

```ts
export default defineConfig({
  extends: [base, node, vitest],
  options: { typeAware: true },
});
```

This also runs the type-aware rules in the `correctness` category, such as
`typescript/no-floating-promises`, as errors.
