# @kazukit/oxlint-plugin-testing

## 0.0.1

### Patch Changes

- 7639785: Initial release of `@kazukit/oxlint-plugin-testing`, an oxlint JS plugin for
  test code written with Vitest or `node:test`.

  It ships one rule, `@kazukit/testing/no-outer-data`, which reports variables
  declared outside a test that the test uses as an expected value (an argument of
  an `expect` matcher or the second argument of a `node:assert` call) or as an
  input of the code under test (read in the actual value, outside callee
  positions). Variables in the test are followed to their initializers. Tests stay
  DAMP: each test shows the input and expected values it depends on.

  Imports, functions, classes, factories, callee positions, `test.each` tables,
  `for...of` loops, and a value passed to setup code that does not flow into the
  asserted expression are not reported. Enable the rule for test files with oxlint
  `overrides`.
