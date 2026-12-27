# @kazukit/oxlint-plugin-neverthrow

## 0.0.1

### Patch Changes

- 268f2ab: Initial release of `@kazukit/oxlint-plugin-neverthrow`, an oxlint JS plugin for
  neverthrow.

  It ships one rule, `@kazukit/neverthrow/no-unsafe-unwrap`, which reports any access to
  `_unsafeUnwrap` / `_unsafeUnwrapErr`. Both throw when the `Result` holds the
  other variant, so the error path escapes the type system.

  Detection is syntactic, so unlike `eslint-plugin-neverthrow`'s `must-use-result`
  it needs no type information. Exempt files with oxlint `overrides`.
