# @kazukit/oxlint-plugin-type-aware

## 0.0.1

### Patch Changes

- 9cf11f9: Initial release of `@kazukit/oxlint-plugin-type-aware`, a type-aware oxlint JS
  plugin for TypeScript built on the TypeScript 7 checker's API
  (`typescript/sync`).

  It ships one rule, `@kazukit/type-aware/no-unused-return-type-member`, which
  reports members of an annotated union return type that no `return` statement
  returns, such as `null` in `function f(): string | null { return "a"; }`.

  The plugin requires `typescript` 7.1.x: 7.0 has a different API, and later
  minor releases may change it again. It finds each file's `tsconfig.json` on its
  own, or uses the one set in `settings["@kazukit/oxlint-typescript"].project`.

- Updated dependencies [9cf11f9]
  - @kazukit/oxlint-typescript@0.0.1
