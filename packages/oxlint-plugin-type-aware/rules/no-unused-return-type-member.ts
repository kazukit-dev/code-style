import {
  getTypeServices,
  isTypeFlagSet,
  unionTypeParts,
} from "@kazukit/oxlint-typescript";
import type { TypeServices } from "@kazukit/oxlint-typescript";
import { defineRule } from "@oxlint/plugins";
import type { ESTree } from "@oxlint/plugins";
import { isTypeNode } from "typescript/unstable/ast/is";
import { isTypeReference, TypeFlags } from "typescript/unstable/sync";
import type { Checker, Type } from "typescript/unstable/sync";

type FunctionNode = ESTree.Function | ESTree.ArrowFunctionExpression;

const UNDECIDABLE_FLAGS =
  TypeFlags.Any |
  TypeFlags.Unknown |
  TypeFlags.TypeParameter |
  TypeFlags.Index |
  TypeFlags.Substitution |
  TypeFlags.IndexedAccess |
  TypeFlags.Conditional;

// `return;` and falling off the end of the body. There is no node to ask the
// checker about, so they are matched against `undefined` and `void` by flag.
const IMPLICIT_UNDEFINED = "implicit-undefined";
type ReturnedPiece = Type | typeof IMPLICIT_UNDEFINED;

type MemberGroup = { label: string; members: Type[] };

const typeArguments = (checker: Checker, type: Type): readonly Type[] =>
  isTypeReference(type) ? checker.getTypeArguments(type) : [];

const staticKeyName = (
  key: ESTree.MethodDefinition["key"],
  computed: boolean,
): string | undefined => {
  if (key.type === "Identifier") return computed ? undefined : key.name;
  if (key.type === "PrivateIdentifier") return `#${key.name}`;
  if (key.type === "Literal") return String(key.value);
  return undefined;
};

const isOverloadImplementation = (node: FunctionNode): boolean => {
  const parent = node.parent;
  if (node.type === "FunctionDeclaration") {
    const statement =
      parent.type === "ExportNamedDeclaration" ||
      parent.type === "ExportDefaultDeclaration"
        ? parent
        : node;
    const container = statement.parent;
    if (!("body" in container) || !Array.isArray(container.body)) return false;
    return container.body.some((sibling: ESTree.Node) => {
      const declaration =
        sibling.type === "ExportNamedDeclaration" ||
        sibling.type === "ExportDefaultDeclaration"
          ? sibling.declaration
          : sibling;
      return (
        declaration?.type === "TSDeclareFunction" &&
        declaration.id?.name === node.id?.name
      );
    });
  }
  if (parent.type === "MethodDefinition") {
    const name = staticKeyName(parent.key, parent.computed);
    if (parent.parent.type !== "ClassBody") return false;
    return parent.parent.body.some(
      (member) =>
        member !== parent &&
        member.type === "MethodDefinition" &&
        member.value.type === "TSEmptyBodyFunctionExpression" &&
        member.static === parent.static &&
        staticKeyName(member.key, member.computed) === name,
    );
  }
  return false;
};

// The `T` of the global `Promise<T>` or `PromiseLike<T>`. A type of the same
// name declared outside TypeScript's lib files is a different type.
const globalPromiseValueType = (
  checker: Checker,
  type: Type,
): Type | undefined => {
  const symbol = type.getSymbol();
  const isGlobalPromise =
    (symbol?.name === "Promise" || symbol?.name === "PromiseLike") &&
    symbol.declarations.length > 0 &&
    symbol.declarations.every((declaration) =>
      /\/lib\.[^/]*\.d\.ts$/.test(declaration.path),
    );
  return isGlobalPromise ? typeArguments(checker, type)[0] : undefined;
};

const containsUndecidableType = (
  checker: Checker,
  type: Type,
  seen: Set<number> = new Set(),
): boolean => {
  if (seen.has(type.id)) return false;
  seen.add(type.id);
  if (isTypeFlagSet(type, UNDECIDABLE_FLAGS)) return true;
  return [
    ...(type.isUnionType() ? type.getTypes() : []),
    ...typeArguments(checker, type),
  ].some((inner) => containsUndecidableType(checker, inner, seen));
};

const groupMembers = (checker: Checker, members: Type[]): MemberGroup[] => {
  const isBooleanLiteral = (member: Type) =>
    isTypeFlagSet(member, TypeFlags.BooleanLiteral);
  const hasBothBooleans = members.filter(isBooleanLiteral).length === 2;
  const grouped = new Map<string, Type[]>();
  for (const member of members) {
    const key =
      hasBothBooleans && isBooleanLiteral(member)
        ? "boolean"
        : isTypeFlagSet(member, TypeFlags.EnumLiteral)
          ? `enum:${checker.getBaseTypeOfLiteralType(member)?.id}`
          : `member:${member.id}`;
    grouped.set(key, [...(grouped.get(key) ?? []), member]);
  }
  return [...grouped].map(([key, membersInGroup]) => {
    const [first] = membersInGroup;
    const enumType =
      first && key.startsWith("enum:")
        ? checker.getBaseTypeOfLiteralType(first)
        : undefined;
    const coversWholeEnum =
      enumType !== undefined &&
      membersInGroup.length > 1 &&
      unionTypeParts(enumType).length === membersInGroup.length;
    const label =
      key === "boolean"
        ? "boolean"
        : coversWholeEnum
          ? checker.typeToString(enumType)
          : membersInGroup
              .map((member) => checker.typeToString(member))
              .join(" | ");
    return { label, members: membersInGroup };
  });
};

const declaredMemberGroups = (
  { checker, tsNodeOf }: TypeServices,
  node: FunctionNode,
  annotation: ESTree.TSType,
): MemberGroup[] | undefined => {
  const typeNode = tsNodeOf(annotation);
  if (!typeNode || !isTypeNode(typeNode)) return undefined;
  const declared = checker.getTypeFromTypeNode(typeNode);
  if (!declared) return undefined;
  const target = node.async
    ? globalPromiseValueType(checker, declared)
    : declared;
  if (!target || !target.isUnionType()) return undefined;
  const members = unionTypeParts(target);
  if (members.some((member) => containsUndecidableType(checker, member))) {
    return undefined;
  }
  const groups = groupMembers(checker, members);
  return groups.length > 1 ? groups : undefined;
};

// What `await` resolves each piece to, following `Awaited<T>`: a type without
// `then` resolves to itself, and the global Promise to its value, recursively.
// Other thenables are left undecided, since their value depends on how `then`
// calls back.
const awaitedPieces = (
  checker: Checker,
  pieces: Type[],
): Type[] | undefined => {
  const resolved: Type[] = [];
  for (const piece of pieces) {
    if (!checker.getPropertyOfType(piece, "then")) {
      resolved.push(piece);
      continue;
    }
    const value = globalPromiseValueType(checker, piece);
    if (!value || containsUndecidableType(checker, value)) return undefined;
    const inner = awaitedPieces(checker, unionTypeParts(value));
    if (!inner) return undefined;
    resolved.push(...inner);
  }
  return resolved;
};

const returnedPieces = (
  { checker, getTypeAtLocation }: TypeServices,
  expression: ESTree.Expression,
  isAsync: boolean,
): Type[] | undefined => {
  const type = getTypeAtLocation(expression);
  if (!type) return undefined;
  const pieces = unionTypeParts(type);
  if (pieces.some((piece) => containsUndecidableType(checker, piece))) {
    return undefined;
  }
  const settled = pieces.filter(
    (piece) => !isTypeFlagSet(piece, TypeFlags.Never),
  );
  return isAsync ? awaitedPieces(checker, settled) : settled;
};

const isCovered = (
  checker: Checker,
  piece: ReturnedPiece,
  member: Type,
): boolean =>
  piece === IMPLICIT_UNDEFINED
    ? isTypeFlagSet(member, TypeFlags.Undefined | TypeFlags.Void)
    : checker.isTypeAssignableTo(piece, member);

// Unused member groups, or undefined when the function must not be reported:
// a returned piece that fits no single member may still produce every member
// (e.g. `{ done: boolean }` returned as `{ done: true } | { done: false }`).
const findUnusedGroups = (
  checker: Checker,
  groups: MemberGroup[],
  pieces: ReturnedPiece[],
): MemberGroup[] | undefined => {
  const used = new Set<MemberGroup>();
  for (const piece of pieces) {
    let fitsAnyMember = false;
    for (const group of groups) {
      for (const member of group.members) {
        if (isCovered(checker, piece, member)) {
          used.add(group);
          fitsAnyMember = true;
        }
      }
    }
    if (!fitsAnyMember) return undefined;
  }
  return groups.filter((group) => !used.has(group));
};

const mayFallOffEnd = (node: FunctionNode): boolean => {
  if (node.body?.type !== "BlockStatement") return false;
  const last = node.body.body.at(-1);
  return last?.type !== "ReturnStatement" && last?.type !== "ThrowStatement";
};

export default defineRule({
  meta: {
    docs: {
      description:
        "Disallow members of an annotated union return type that no return statement returns",
    },
    messages: {
      unusedMember:
        "`{{member}}` is in the return type, but no return statement returns it. Remove it from the return type.",
    },
  },
  create(context) {
    const frames: { returns: (ESTree.Expression | null)[] }[] = [];

    const enter = () => {
      frames.push({ returns: [] });
    };

    const exit = (node: FunctionNode) => {
      const frame = frames.pop();
      const annotation = node.returnType?.typeAnnotation;
      if (!frame || !annotation || node.generator || !node.body) return;
      if (isOverloadImplementation(node)) return;

      const services = getTypeServices(context);
      if (!services) return;
      const groups = declaredMemberGroups(services, node, annotation);
      if (!groups) return;

      const returns =
        node.body.type === "BlockStatement" ? frame.returns : [node.body];
      const pieces: ReturnedPiece[] = mayFallOffEnd(node)
        ? [IMPLICIT_UNDEFINED]
        : [];
      for (const argument of returns) {
        if (argument === null) {
          pieces.push(IMPLICIT_UNDEFINED);
          continue;
        }
        const returned = returnedPieces(services, argument, node.async);
        if (!returned) return;
        pieces.push(...returned);
      }
      if (pieces.length === 0) return;

      const unusedGroups = findUnusedGroups(services.checker, groups, pieces);
      if (!unusedGroups) return;
      for (const group of unusedGroups) {
        context.report({
          messageId: "unusedMember",
          data: { member: group.label },
          node: annotation,
        });
      }
    };

    return {
      FunctionDeclaration: enter,
      FunctionExpression: enter,
      ArrowFunctionExpression: enter,
      ReturnStatement(node) {
        frames.at(-1)?.returns.push(node.argument);
      },
      "FunctionDeclaration:exit": exit,
      "FunctionExpression:exit": exit,
      "ArrowFunctionExpression:exit": exit,
    };
  },
});
