import { defineRule } from "@oxlint/plugins";
import type {
  Context,
  ESTree,
  Reference,
  Scope,
  Variable,
} from "@oxlint/plugins";

type TestFunction = ESTree.ArrowFunctionExpression | ESTree.Function;
type RegionKind = "expected" | "input";

interface Assertion {
  actual: ESTree.Argument | undefined;
  expected: ESTree.Argument[];
}

const TEST_SOURCES = new Set(["vitest", "node:test"]);
const TEST_NAMES = new Set(["test", "it"]);
const NO_EXPECTED_ASSERTS = new Set(["ok", "ifError"]);
const ASSERT_SOURCES = new Set([
  "node:assert",
  "node:assert/strict",
  "assert",
  "assert/strict",
]);

const moduleExportName = (node: ESTree.ModuleExportName): string =>
  node.type === "Literal" ? node.value : node.name;

const isTestImport = (
  specifier: ESTree.ImportDeclarationSpecifier,
  source: string,
): boolean => {
  if (!TEST_SOURCES.has(source)) return false;
  if (specifier.type === "ImportSpecifier") {
    return TEST_NAMES.has(moduleExportName(specifier.imported));
  }
  return specifier.type === "ImportDefaultSpecifier" && source === "node:test";
};

const isExpectImport = (
  specifier: ESTree.ImportDeclarationSpecifier,
  source: string,
): boolean =>
  source === "vitest" &&
  specifier.type === "ImportSpecifier" &&
  moduleExportName(specifier.imported) === "expect";

const rootIdentifier = (
  callee: ESTree.Expression,
): ESTree.IdentifierReference | null => {
  let node = callee;
  for (;;) {
    if (node.type === "MemberExpression") node = node.object;
    else if (node.type === "CallExpression") node = node.callee;
    else if (node.type === "TaggedTemplateExpression") node = node.tag;
    else break;
  }
  return node.type === "Identifier" ? node : null;
};

const findVariable = (
  context: Context,
  id: ESTree.IdentifierReference,
): Variable | null => {
  for (
    let scope: Scope | null = context.sourceCode.getScope(id);
    scope !== null;
    scope = scope.upper
  ) {
    const variable = scope.set.get(id.name);
    if (variable !== undefined) return variable;
  }
  return null;
};

const isGlobal = (context: Context, id: ESTree.IdentifierReference): boolean =>
  (findVariable(context, id)?.defs.length ?? 0) === 0;

const importOf = (
  context: Context,
  id: ESTree.IdentifierReference,
): { specifier: ESTree.ImportDeclarationSpecifier; source: string } | null => {
  const def = findVariable(context, id)?.defs[0];
  if (
    def?.type !== "ImportBinding" ||
    def.parent?.type !== "ImportDeclaration"
  ) {
    return null;
  }
  if (
    def.node.type !== "ImportSpecifier" &&
    def.node.type !== "ImportDefaultSpecifier" &&
    def.node.type !== "ImportNamespaceSpecifier"
  ) {
    return null;
  }
  return { specifier: def.node, source: def.parent.source.value };
};

const isTestCallee = (
  context: Context,
  callee: ESTree.Expression,
  candidateNames: ReadonlySet<string>,
): boolean => {
  const id = rootIdentifier(callee);
  if (id === null || !candidateNames.has(id.name)) return false;
  if (isGlobal(context, id)) return TEST_NAMES.has(id.name);
  const imported = importOf(context, id);
  return imported !== null && isTestImport(imported.specifier, imported.source);
};

const isExpectIdentifier = (
  context: Context,
  id: ESTree.IdentifierReference,
): boolean => {
  if (isGlobal(context, id)) return id.name === "expect";
  const imported = importOf(context, id);
  return (
    imported !== null && isExpectImport(imported.specifier, imported.source)
  );
};

const outermostMatcherCall = (
  expectCall: ESTree.CallExpression,
): ESTree.CallExpression | null => {
  let node: ESTree.Node = expectCall;
  let matcher: ESTree.CallExpression | null = null;
  for (;;) {
    const parent: ESTree.Node | null = node.parent;
    if (parent?.type === "MemberExpression" && parent.object === node) {
      node = parent;
    } else if (parent?.type === "CallExpression" && parent.callee === node) {
      node = parent;
      matcher = parent;
    } else {
      return matcher;
    }
  }
};

const toExpectAssertion = (
  context: Context,
  node: ESTree.CallExpression,
  expectNames: ReadonlySet<string>,
): Assertion | null => {
  const { callee } = node;
  const id =
    callee.type === "Identifier"
      ? callee
      : callee.type === "MemberExpression" &&
          !callee.computed &&
          callee.property.type === "Identifier" &&
          callee.property.name === "soft" &&
          callee.object.type === "Identifier"
        ? callee.object
        : null;
  if (id === null || !expectNames.has(id.name)) return null;
  if (!isExpectIdentifier(context, id)) return null;
  return {
    actual: node.arguments[0],
    expected: outermostMatcherCall(node)?.arguments ?? [],
  };
};

const toAssertAssertion = (
  context: Context,
  node: ESTree.CallExpression,
  assertNames: ReadonlySet<string>,
): Assertion | null => {
  const { callee } = node;
  const id =
    callee.type === "Identifier"
      ? callee
      : callee.type === "MemberExpression" &&
          callee.object.type === "Identifier"
        ? callee.object
        : null;
  if (id === null || !assertNames.has(id.name)) return null;
  const imported = importOf(context, id);
  if (imported === null || !ASSERT_SOURCES.has(imported.source)) return null;
  const { specifier } = imported;
  const isModuleObject =
    specifier.type !== "ImportSpecifier" ||
    moduleExportName(specifier.imported) === "strict";
  if (callee.type === "MemberExpression" && !isModuleObject) return null;
  const method =
    callee.type === "MemberExpression"
      ? callee.property.type === "Identifier"
        ? callee.property.name
        : null
      : isModuleObject
        ? "ok"
        : moduleExportName(specifier.imported);
  const takesExpected = method === null || !NO_EXPECTED_ASSERTS.has(method);
  return {
    actual: node.arguments[0],
    expected: takesExpected ? node.arguments.slice(1, 2) : [],
  };
};

const isTestFunction = (node: ESTree.Argument): node is TestFunction =>
  node.type === "ArrowFunctionExpression" || node.type === "FunctionExpression";

const isInside = (node: ESTree.Node, ancestor: ESTree.Node): boolean => {
  for (let p = node.parent; p !== null; p = p.parent) {
    if (p === ancestor) return true;
  }
  return false;
};

const hasTypeQueryAncestor = (
  node: ESTree.Node,
  stop: ESTree.Node,
): boolean => {
  for (let p = node.parent; p !== null && p !== stop; p = p.parent) {
    if (p.type === "TSTypeQuery") return true;
  }
  return false;
};

const isNamePosition = (id: ESTree.Node): boolean => {
  let node = id;
  while (
    (node.parent?.type === "MemberExpression" ||
      node.parent?.type === "JSXMemberExpression") &&
    node.parent.object === node
  ) {
    node = node.parent;
  }
  const parent = node.parent;
  if (parent?.type === "CallExpression" || parent?.type === "NewExpression") {
    return parent.callee === node;
  }
  return (
    (parent?.type === "JSXOpeningElement" ||
      parent?.type === "JSXClosingElement") &&
    parent.name === node
  );
};

const declaratorOf = (variable: Variable): ESTree.VariableDeclarator | null => {
  const def = variable.defs[0];
  return def?.type === "Variable" && def.node.type === "VariableDeclarator"
    ? def.node
    : null;
};

const isOuterData = (variable: Variable, fn: TestFunction): boolean => {
  const declarator = declaratorOf(variable);
  if (declarator === null || isInside(declarator, fn)) return false;
  const loop = declarator.parent.parent;
  if (loop?.type === "ForOfStatement" || loop?.type === "ForInStatement") {
    return false;
  }
  const init = declarator.init;
  return (
    init === null ||
    (init.type !== "ArrowFunctionExpression" &&
      init.type !== "FunctionExpression" &&
      init.type !== "ClassExpression")
  );
};

const collectReferences = (scope: Scope, into: Reference[]): Reference[] => {
  into.push(...scope.references);
  for (const child of scope.childScopes) collectReferences(child, into);
  return into;
};

const closestRegion = <T>(
  node: ESTree.Node,
  regions: ReadonlyMap<ESTree.Node, T>,
  stop: ESTree.Node,
): T | null => {
  for (
    let n: ESTree.Node | null = node;
    n !== null && n !== stop;
    n = n.parent
  ) {
    const region = regions.get(n);
    if (region !== undefined) return region;
  }
  return null;
};

export default defineRule({
  meta: {
    docs: {
      description:
        "Disallow expected values and inputs of the code under test that are declared outside the test (DAMP)",
    },
    messages: {
      outerExpected:
        "`{{name}}` is an expected value declared outside the test. Write the expected value inside the test.",
      outerInput:
        "`{{name}}` is passed to the code under test but is declared outside the test. Write the values the result depends on inside the test, or pass them to a factory function called in the test.",
    },
  },
  create(context) {
    const testNames = new Set(TEST_NAMES);
    const expectNames = new Set(["expect"]);
    const assertNames = new Set<string>();
    const testFunctions = new Set<ESTree.Node>();
    const assertions: Assertion[] = [];

    const outermostTestFunction = (node: ESTree.Node): TestFunction | null => {
      let found: TestFunction | null = null;
      for (let p = node.parent; p !== null; p = p.parent) {
        if (
          testFunctions.has(p) &&
          (p.type === "ArrowFunctionExpression" ||
            p.type === "FunctionExpression")
        ) {
          found = p;
        }
      }
      return found;
    };

    const check = (fn: TestFunction, fnAssertions: Assertion[]): void => {
      const scope = context.sourceCode.scopeManager.acquire(fn);
      if (scope === null) return;
      const references = collectReferences(scope, []).filter(
        (ref) =>
          ref.resolved !== null &&
          ref.isRead() &&
          !hasTypeQueryAncestor(ref.identifier, fn),
      );

      const regions = new Map<ESTree.Node, Set<RegionKind>>();
      const queue: [ESTree.Node, RegionKind][] = [];
      const addRegion = (node: ESTree.Node, kind: RegionKind): void => {
        const kinds = regions.get(node) ?? new Set<RegionKind>();
        if (kinds.has(kind)) return;
        kinds.add(kind);
        regions.set(node, kinds);
        queue.push([node, kind]);
      };
      for (const { actual, expected } of fnAssertions) {
        if (actual !== undefined) addRegion(actual, "input");
        for (const argument of expected) addRegion(argument, "expected");
      }

      for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
        const [root, kind] = item;
        for (const ref of references) {
          const id = ref.identifier;
          if (id !== root && !isInside(id, root)) continue;
          const declarator = ref.resolved && declaratorOf(ref.resolved);
          if (!declarator?.init || !isInside(declarator, fn)) continue;
          addRegion(declarator.init, kind);
        }
      }

      for (const ref of references) {
        if (ref.resolved === null || !isOuterData(ref.resolved, fn)) continue;
        if (isNamePosition(ref.identifier)) continue;
        const kinds = closestRegion(ref.identifier, regions, fn);
        if (kinds === null) continue;
        const messageId = kinds.has("expected")
          ? "outerExpected"
          : "outerInput";
        context.report({
          messageId,
          data: { name: ref.identifier.name },
          node: ref.identifier,
        });
      }
    };

    return {
      Program(program) {
        for (const statement of program.body) {
          if (statement.type !== "ImportDeclaration") continue;
          const source = statement.source.value;
          for (const specifier of statement.specifiers) {
            if (isTestImport(specifier, source)) {
              testNames.add(specifier.local.name);
            }
            if (isExpectImport(specifier, source)) {
              expectNames.add(specifier.local.name);
            }
            if (ASSERT_SOURCES.has(source)) {
              assertNames.add(specifier.local.name);
            }
          }
        }
      },
      CallExpression(node) {
        const assertion =
          toExpectAssertion(context, node, expectNames) ??
          toAssertAssertion(context, node, assertNames);
        if (assertion !== null) assertions.push(assertion);

        if (!isTestCallee(context, node.callee, testNames)) return;
        for (const argument of node.arguments) {
          if (isTestFunction(argument)) testFunctions.add(argument);
        }
      },
      "Program:exit"() {
        const byFunction = new Map<TestFunction, Assertion[]>();
        for (const assertion of assertions) {
          const anchor = assertion.actual ?? assertion.expected[0];
          if (anchor === undefined) continue;
          const fn = outermostTestFunction(anchor);
          if (fn === null) continue;
          byFunction.set(fn, [...(byFunction.get(fn) ?? []), assertion]);
        }
        for (const [fn, fnAssertions] of byFunction) check(fn, fnAssertions);
      },
    };
  },
});
