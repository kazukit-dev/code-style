# @kazukit/oxlint-plugin-testing

[oxlint](https://github.com/oxc-project/oxc) plugin for test code written with
[Vitest](https://vitest.dev/) or [`node:test`](https://nodejs.org/api/test.html).

## Install

```bash
pnpm add -D @kazukit/oxlint-plugin-testing oxlint
```

## Usage

Register the plugin under `jsPlugins` and turn on the rules you need for test
files.

```ts
// oxlint.config.ts
import { defineConfig } from "oxlint";

export default defineConfig({
  jsPlugins: ["@kazukit/oxlint-plugin-testing"],
  overrides: [
    {
      files: ["**/*.{spec,test}.{js,jsx,ts,tsx}"],
      rules: {
        "@kazukit/testing/no-outer-data": "error",
      },
    },
  ],
});
```

`jsPlugins` takes a specifier (package name or path), not an imported plugin object.

## Rules

### `@kazukit/testing/no-outer-data`

Disallows expected values and inputs of the code under test that are declared
outside the test. Tests should be DAMP (Descriptive And Meaningful Phrases): a
reader should see what goes in and what comes out without scrolling to a shared
variable.

```ts
import { expect, test } from "vitest";

// ✗ the expected value is declared outside the test
const expected = 900;

test("regular members get 10% off", () => {
  expect(calculatePrice({ price: 1000, isPremium: false })).toBe(expected);
});

// ✗ the input passed to the code under test is declared outside the test
const defaultInput = { price: 1000, isPremium: false };

test("premium members get 20% off", () => {
  expect(calculatePrice({ ...defaultInput, isPremium: true })).toBe(800);
});

// ✗ also reported when the result is captured in a variable first
test("regular members get 10% off", () => {
  const result = calculatePrice(defaultInput);
  expect(result).toBe(900);
});
```

```ts
import { expect, test } from "vitest";

// ✓ the input and the expected value are written in the test
test("regular members get 10% off", () => {
  const result = calculatePrice({ price: 1000, isPremium: false });
  expect(result).toBe(900);
});

// ✓ a factory called in the test, with the props that matter written out
const createInput = (overrides) => ({
  price: 1000,
  isPremium: false,
  ...overrides,
});

test("premium members get 20% off", () => {
  expect(calculatePrice(createInput({ price: 1000, isPremium: true }))).toBe(
    800,
  );
});

// ✓ a value passed to setup code that does not flow into the asserted
//   expression is not reported
const seed = { id: 1, name: "Alice" };

test("counts the seeded user", () => {
  insert(seed);
  expect(countUsers()).toBe(1);
});
```

`node:test` with `node:assert` is supported too. The first argument of an
assertion is the actual value, and the second argument is the expected value.

```ts
import assert from "node:assert/strict";
import { test } from "node:test";

const defaultInput = { price: 1000, isPremium: false };

test("regular members get 10% off", () => {
  // ✗ defaultInput is an input declared outside the test
  assert.equal(calculatePrice(defaultInput), 900);
});
```

#### How it decides

- **Tests:** a call whose root identifier is `test` or `it` imported from
  `vitest` or `node:test` (aliases included), the default import of
  `node:test`, or a global `test` / `it` (Vitest globals, whether undeclared or
  declared with oxlint `env` / `globals`). Modifiers such as `.only`, `.skip`,
  `.concurrent`, `.skipIf(c)(…)`, `.each(table)(…)` and
  ``.each`…`(…)`` are followed to that root. The test function is an arrow or
  function expression passed directly to the call. Only the outermost test
  function is checked, so a `node:test` subtest may read variables of its
  parent test.
- **Assertions in a test:** `expect(actual)` and `expect.soft(actual)` with
  `expect` global or imported from `vitest`, followed through `.not`,
  `.resolves`, `.rejects` and so on to the matcher call; and functions imported
  from `node:assert`, `node:assert/strict`, `assert` or `assert/strict`
  (`assert(…)`, `assert.equal(…)`, or a named import such as `equal(…)`).
- **Outer variables:** `const` / `let` / `var` declared outside the test
  function, whatever their value. Imports, functions, classes, enums, and
  variables initialized with an arrow function, a function expression or a
  class expression (factories) are not outer variables.
- **Expected values (`outerExpected`):** an outer variable read anywhere in the
  matcher's arguments, or in the second argument of an `assert` call. Later
  arguments (the message) are not checked, and `assert(…)`, `assert.ok(…)`
  and `assert.ifError(…)` have no expected value.
- **Inputs (`outerInput`):** an outer variable read anywhere in the actual
  value, such as `defaultInput` in `expect(f(defaultInput))`,
  `expect(defaultInput.price)` or `expect(total + defaultInput.offset)`.
- **Callee positions** are skipped in both the actual and the expected value,
  including the root of a callee's member chain, so `service` in
  `expect(service.compute(1))` or `toBe(service.compute(1))` is not reported.
  JSX element names, such as `Styled` in `<Styled />` or `Ui` in `<Ui.Card />`,
  are skipped the same way.
- **Variables in the test** that appear in those positions are followed to
  their initializers, so `const result = f(defaultInput); expect(result)`
  reports `defaultInput`. Reassignments are not followed.
- Each reference is reported once. A reference that is both an expected value
  and an input is reported as an expected value.

The rule has no options and no autofix.

#### What is not reported

- A value passed to setup code that does not flow into the asserted
  expression, or a value only written to a log. A value that does flow in is
  reported: `const repo = createRepo(seed); expect(repo.count())` reports
  `seed`.
- Assertions inside hooks such as `beforeEach`, or outside test functions.
- Tables for `test.each`, `describe.each` and `test.for`. Their values arrive
  as parameters of the test function.
- Loop variables of `for...of` and `for...in`, which play the same role as a
  `test.each` table.

#### Accepted false positives

- An outer value read in the actual value even though it is not test data,
  such as `const server = setupServer()` used as
  `expect((await fetch(server.url)).status)`, or `const fetchMock = vi.fn()`
  used as `expect(fetchMock).toHaveBeenCalled()`. Silence it with a disable
  comment.

#### Known misses

- Outer data used inside an outer factory function.
- Values that reach an assertion other than through a test variable's
  initializer, such as a reassignment or a `push` into an array.
- Tests declared with a `test` built by `test.extend()`, imported from a module
  other than `vitest` / `node:test`, or loaded with `require("node:test")`.
- Test functions passed by name, such as `test("x", runCase)`.
- The receiver of a method call, because it is a callee position:
  `prices` in `expect(prices.map(f))` and `user` in
  `expect(user.canDelete(x))`.
- Function declarations inside the test. Only variable initializers are
  followed.
- Destructuring defaults and loop variables inside the test, such as
  `const { rate = RATE } = input` or `for (const v of [outer])`.
- Assertions not listed above: the `expect` of a Vitest fixture
  (`({ expect }) => …`), `t.assert.*` in `node:test`,
  `import { assert } from "vitest"` (Chai), and `assert.strict.equal(…)`.

## Exempting files

Use oxlint's `overrides` to turn the rule off for files where shared values are
acceptable.

```ts
// oxlint.config.ts
import { defineConfig } from "oxlint";

export default defineConfig({
  jsPlugins: ["@kazukit/oxlint-plugin-testing"],
  overrides: [
    {
      files: ["**/*.{spec,test}.{js,jsx,ts,tsx}"],
      rules: {
        "@kazukit/testing/no-outer-data": "error",
      },
    },
    {
      files: ["e2e/**/*.test.ts"],
      rules: {
        "@kazukit/testing/no-outer-data": "off",
      },
    },
  ],
});
```

For a one-off exception, use a disable comment instead.

```ts
// oxlint-disable-next-line @kazukit/testing/no-outer-data
expect((await fetch(server.url)).status).toBe(200);
```
