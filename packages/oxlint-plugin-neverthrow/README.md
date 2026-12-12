# @kazukit/oxlint-plugin-neverthrow

[oxlint](https://github.com/oxc-project/oxc) plugin for [neverthrow](https://github.com/supermacro/neverthrow).

## Install

```bash
pnpm add -D @kazukit/oxlint-plugin-neverthrow oxlint
```

## Usage

Register the plugin under `jsPlugins` and turn on the rules you need.

```ts
// oxlint.config.ts
import { defineConfig } from "oxlint";

export default defineConfig({
  jsPlugins: ["@kazukit/oxlint-plugin-neverthrow"],
  rules: {
    "@kazukit/neverthrow/no-unsafe-unwrap": "error",
  },
});
```

`jsPlugins` takes a specifier (package name or path), not an imported plugin object.

## Rules

### `@kazukit/neverthrow/no-unsafe-unwrap`

Disallows `_unsafeUnwrap()` and `_unsafeUnwrapErr()`. Both throw when the `Result`
holds the other variant, which defeats the point of returning a `Result` in the
first place — the error path escapes the type system and becomes an exception.

```ts
// ✗ throws if the Result is an Err
const value = getUser(id)._unsafeUnwrap();

// ✓ both variants stay in the type system
const value = getUser(id).unwrapOr(defaultUser);
const value = getUser(id).match(toUser, toFallback);
```

Detection is syntactic — any `_unsafeUnwrap` / `_unsafeUnwrapErr` member access is
reported, including `result["_unsafeUnwrap"]()` and references that are never
called. The rule has no options.

> [!NOTE]
> This is not a port of `eslint-plugin-neverthrow`'s `must-use-result`. That rule
> needs the TypeScript type checker to decide whether an expression is a `Result`.
> This plugin stays syntactic, so it needs no `tsconfig` and no TypeScript process.

## Exempting files

Use oxlint's `overrides` to turn the rule off where the throwing behavior is
acceptable, such as tests.

```ts
// oxlint.config.ts
import { defineConfig } from "oxlint";

export default defineConfig({
  jsPlugins: ["@kazukit/oxlint-plugin-neverthrow"],
  rules: {
    "@kazukit/neverthrow/no-unsafe-unwrap": "error",
  },
  overrides: [
    {
      files: ["**/*.{spec,test}.{js,jsx,ts,tsx}"],
      rules: {
        "@kazukit/neverthrow/no-unsafe-unwrap": "off",
      },
    },
  ],
});
```

For a one-off exception, use a disable comment instead.

```ts
// oxlint-disable-next-line @kazukit/neverthrow/no-unsafe-unwrap
const value = getUser(id)._unsafeUnwrap();
```
