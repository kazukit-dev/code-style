# @kazukit/oxlint-typescript

## 0.0.1

### Patch Changes

- 9cf11f9: Initial release of `@kazukit/oxlint-typescript`, shared TypeScript type services
  for oxlint JS plugins built on the TypeScript 7 checker's API
  (`typescript/sync`).

  `getTypeServices(context)` returns the checker for the linted file and maps
  ESTree nodes to TypeScript nodes. Plugins that load the same copy of the package
  share one TypeScript process. It also exports the `unionTypeParts` and
  `isTypeFlagSet` helpers.

  The package requires `typescript` 7.1.x: 7.0 has a different API, and later
  minor releases may change it again. It finds each file's `tsconfig.json` on its
  own, or uses the one set in `settings["@kazukit/oxlint-typescript"].project`.
