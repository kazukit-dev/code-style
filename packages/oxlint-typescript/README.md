# @kazukit/oxlint-typescript

Shared TypeScript type services for [oxlint](https://github.com/oxc-project/oxc)
JS plugins. It runs the TypeScript 7 checker through its experimental API
(`typescript/unstable/sync`) and maps oxlint's ESTree nodes to TypeScript nodes,
so type-aware plugins do not each manage their own TypeScript process.

This package is a library for plugin authors. It has no rules of its own.

## Install

In a plugin's `package.json`, put `@kazukit/oxlint-typescript` and
`@oxlint/plugins` in `dependencies`, and `typescript` in `peerDependencies`:

```json
{
  "dependencies": {
    "@kazukit/oxlint-typescript": "~0.0.1",
    "@oxlint/plugins": "^1.75.0"
  },
  "peerDependencies": {
    "typescript": "~7.0.0"
  }
}
```

`typescript` must be 7.0.x, since the unstable API can change in any minor
release. It is a peer dependency so that the plugin uses the project's
`typescript`.

## API

### `getTypeServices(context)`

Returns the `TypeServices` for the file being linted, or `undefined` when no
`tsconfig.json` is found for it, the configured `project` does not exist, or the
file is not part of its project. In that case one warning is printed per
process.

`TypeServices`, and every `Type` and node it returns, are valid only while the
current file is being linted. The snapshot behind them is disposed when a later
file or lint run updates it, so do not keep them across files.

```ts
import { defineRule } from "@oxlint/plugins";
import { getTypeServices } from "@kazukit/oxlint-typescript";

export default defineRule({
  create(context) {
    return {
      ReturnStatement(node) {
        const services = getTypeServices(context);
        if (!services || !node.argument) return;
        const type = services.getTypeAtLocation(node.argument);
        // ...
      },
    };
  },
});
```

### `TypeServices`

- `checker`: the TypeScript `Checker` of the file's project
- `tsNodeOf(node)`: the TypeScript node for an ESTree node, or `undefined`
- `getTypeAtLocation(node)`: `checker.getTypeAtLocation` of `tsNodeOf(node)`,
  or `undefined` when there is no such node

### Where `tsNodeOf` returns `undefined`

`tsNodeOf` maps expressions, patterns, types, declarations and class or
interface members. It returns `undefined` for:

- `Program`
- statements, such as `ExpressionStatement`, `BlockStatement`,
  `VariableDeclaration` and `ReturnStatement`
- module syntax, such as `ImportDeclaration`, `ExportNamedDeclaration`,
  `TSExportAssignment` and `TSImportEqualsDeclaration`
- wrappers that exist only in ESTree: `TSTypeAnnotation`,
  `TSTypeParameterDeclaration`, `TSTypeParameterInstantiation`, `ClassBody`,
  `TSInterfaceBody`, `TSEnumBody`, `TSModuleBlock`, `TemplateElement`,
  `JSXClosingElement`, `JSXOpeningFragment`, `JSXClosingFragment`,
  `JSXEmptyExpression` and `ImportDefaultSpecifier`
- nodes with no TypeScript node of the same kind at the same position, such as
  the `constructor` key and the `import` of `import.meta`

The checker has no useful answer for statements and module syntax. A method's
`FunctionExpression` maps to the method, since TypeScript has no separate
function node for it.

### `unionTypeParts(type)`

The members of a union type, with nested unions flattened. A type that is not a
union is returned alone. `boolean` gives `false` and `true`.

### `isTypeFlagSet(type, flags)`

Whether `type.flags` has any of `flags` (a `TypeFlags` value).

### `SETTINGS_KEY` and `TypeScriptSettings`

`SETTINGS_KEY` is `"@kazukit/oxlint-typescript"`, the key under oxlint's
`settings` that this package reads. `TypeScriptSettings` is the type of its
value, described in [Settings](#settings).

## Settings

Each file is checked with the nearest `tsconfig.json` above it. To use one
`tsconfig` for every file instead, set `project`, resolved against the directory
oxlint runs in. The setting applies to every plugin built on this package.
A `project` that is not a string (such as typescript-eslint's `true` or an
array) is ignored with a warning.

```ts
// oxlint.config.ts
export default defineConfig({
  settings: {
    "@kazukit/oxlint-typescript": {
      project: "./tsconfig.app.json",
    },
  },
});
```

## Sharing the TypeScript process

Each loaded copy of this package starts one TypeScript process and keeps one
snapshot. Plugins in the same oxlint process share them when they load this
package from the same real path. A copy is separate when its real path differs:
plugins depend on different versions of this package, or the package manager
installs it more than once, as pnpm does for each `typescript` it resolves the
peer dependency to. Separate copies still give the same results; they only make
linting slower.
