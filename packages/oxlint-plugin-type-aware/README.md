# @kazukit/oxlint-plugin-type-aware

Type-aware [oxlint](https://github.com/oxc-project/oxc) plugin for TypeScript.
Type information comes from the TypeScript 7 checker, through its experimental
API (`typescript/unstable/sync`).

## Install

```bash
pnpm add -D @kazukit/oxlint-plugin-type-aware oxlint typescript@~7.0.0
```

`typescript` must be 7.0.x. The plugin uses TypeScript's unstable API, which can
change in any minor release.

## Usage

Register the plugin under `jsPlugins` and turn on the rules you need.

```ts
// oxlint.config.ts
import { defineConfig } from "oxlint";

export default defineConfig({
  jsPlugins: ["@kazukit/oxlint-plugin-type-aware"],
  rules: {
    "@kazukit/type-aware/no-unused-return-type-member": "error",
  },
});
```

`jsPlugins` takes a specifier (package name or path), not an imported plugin object.

Each file is checked with the nearest `tsconfig.json` above it. To use one
`tsconfig` for every file instead, set `project`, resolved against the directory
oxlint runs in.

```ts
export default defineConfig({
  jsPlugins: ["@kazukit/oxlint-plugin-type-aware"],
  settings: {
    "@kazukit/oxlint-typescript": {
      project: "./tsconfig.app.json",
    },
  },
  rules: {
    "@kazukit/type-aware/no-unused-return-type-member": "error",
  },
});
```

When no `tsconfig.json` is found for a file, or the file is not part of its
project, the type-aware rules skip that file and the plugin prints one warning
per process.

Type information is provided by `@kazukit/oxlint-typescript`, which also reads
the `settings` above. Other plugins built on it in the same oxlint process share
one TypeScript process with this plugin.

That process reads the project from disk again at the start of every lint run,
so saved changes to sources, tsconfigs, and installed packages are picked up on
the next check.
Text that has not been saved yet (in an editor) is checked as it is for the file
being linted; other files are read from disk.

## Rules

### `@kazukit/type-aware/no-unused-return-type-member`

Reports members of an annotated union return type that no `return` statement
returns. A member that is never returned makes every caller handle a case that
cannot happen.

```ts
// ✗ number is never returned
function foo(): string | number {
  return "hello";
}

// ✗ null is never returned
function bar(): string | null {
  return "hello";
}

// ✓ both members are returned
function baz(flag: boolean): string | number {
  return flag ? "hello" : 123;
}

// ✓ the return type does not have to be narrowed to a literal type
function qux(): string {
  return "hello";
}
```

Function declarations, function expressions, arrow functions (including
callbacks), methods, and getters with a return type annotation are checked.

How returns are matched against the return type:

- `boolean` and each enum count as one member, so `return true` alone does not
  report `false`. A union of literal types you wrote, such as `"a" | "b"`, is
  checked member by member.
- In `async` functions, the `T` of `Promise<T>` is checked, and returned values
  are resolved the way `await` resolves them: the global `Promise<T>` counts as
  returning `T`, through any nesting.
- `return;`, and a body whose last statement is neither `return` nor `throw`,
  count as returning `undefined`.
- Returns inside nested functions and classes belong to those functions.

The rule stays silent rather than risk a false report. It skips a function when:

- a returned value could produce several members at once and fits none of them
  alone, such as `{ done: boolean }` returned as `{ done: true } | { done: false }`
- the return type or a returned value contains `any`, `unknown`, or a type
  parameter
- an `async` function returns a thenable other than the global `Promise`
- the function is a generator or an overload implementation

The rule has no options.
