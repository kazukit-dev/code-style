import type { ESTree } from "@oxlint/plugins";
import { SyntaxKind } from "typescript/unstable/ast";
import type { Node, SourceFile } from "typescript/unstable/ast";

type Match = "sameRange" | "sameStart" | "rangeFromExportOrDecorator";
type Entry = { kinds: readonly SyntaxKind[]; match: Match };

const K = SyntaxKind;
const sameRange = (...kinds: SyntaxKind[]): Entry => ({
  kinds,
  match: "sameRange",
});
// The ESTree range of these also covers a type annotation or `?`.
const sameStart = (...kinds: SyntaxKind[]): Entry => ({
  kinds,
  match: "sameStart",
});
// TS puts `export` and decorators inside the declaration; ESTree does not.
const rangeFromExportOrDecorator = (...kinds: SyntaxKind[]): Entry => ({
  kinds,
  match: "rangeFromExportOrDecorator",
});

const table = {
  Identifier: sameStart(K.Identifier),
  PrivateIdentifier: sameStart(K.PrivateIdentifier),
  Literal: sameRange(
    K.StringLiteral,
    K.NumericLiteral,
    K.BigIntLiteral,
    K.RegularExpressionLiteral,
    K.TrueKeyword,
    K.FalseKeyword,
    K.NullKeyword,
  ),
  TemplateLiteral: sameRange(
    K.TemplateExpression,
    K.NoSubstitutionTemplateLiteral,
  ),
  ThisExpression: sameRange(K.ThisKeyword),
  Super: sameRange(K.SuperKeyword),
  ArrayExpression: sameRange(K.ArrayLiteralExpression),
  ObjectExpression: sameRange(K.ObjectLiteralExpression),
  Property: sameRange(
    K.PropertyAssignment,
    K.ShorthandPropertyAssignment,
    K.MethodDeclaration,
    K.GetAccessor,
    K.SetAccessor,
    K.BindingElement,
  ),
  SpreadElement: sameRange(K.SpreadElement, K.SpreadAssignment),
  FunctionExpression: sameRange(K.FunctionExpression),
  ArrowFunctionExpression: sameRange(K.ArrowFunction),
  ClassExpression: sameRange(K.ClassExpression),
  CallExpression: sameRange(K.CallExpression),
  ImportExpression: sameRange(K.CallExpression),
  NewExpression: sameRange(K.NewExpression),
  TaggedTemplateExpression: sameRange(K.TaggedTemplateExpression),
  MemberExpression: sameRange(
    K.PropertyAccessExpression,
    K.ElementAccessExpression,
  ),
  ChainExpression: sameRange(
    K.PropertyAccessExpression,
    K.ElementAccessExpression,
    K.CallExpression,
    K.NonNullExpression,
  ),
  MetaProperty: sameRange(K.MetaProperty),
  UnaryExpression: sameRange(
    K.PrefixUnaryExpression,
    K.TypeOfExpression,
    K.VoidExpression,
    K.DeleteExpression,
  ),
  UpdateExpression: sameRange(
    K.PrefixUnaryExpression,
    K.PostfixUnaryExpression,
  ),
  BinaryExpression: sameRange(K.BinaryExpression),
  LogicalExpression: sameRange(K.BinaryExpression),
  AssignmentExpression: sameRange(K.BinaryExpression),
  SequenceExpression: sameRange(K.BinaryExpression),
  ConditionalExpression: sameRange(K.ConditionalExpression),
  AwaitExpression: sameRange(K.AwaitExpression),
  YieldExpression: sameRange(K.YieldExpression),
  TSAsExpression: sameRange(K.AsExpression),
  TSSatisfiesExpression: sameRange(K.SatisfiesExpression),
  TSTypeAssertion: sameRange(K.TypeAssertionExpression),
  TSNonNullExpression: sameRange(K.NonNullExpression),
  TSInstantiationExpression: sameRange(K.ExpressionWithTypeArguments),
  Decorator: sameRange(K.Decorator),

  JSXElement: sameRange(K.JsxElement, K.JsxSelfClosingElement),
  JSXOpeningElement: sameRange(K.JsxOpeningElement, K.JsxSelfClosingElement),
  JSXFragment: sameRange(K.JsxFragment),
  JSXExpressionContainer: sameRange(K.JsxExpression),
  JSXSpreadChild: sameRange(K.JsxExpression),
  JSXAttribute: sameRange(K.JsxAttribute),
  JSXSpreadAttribute: sameRange(K.JsxSpreadAttribute),
  JSXText: sameRange(K.JsxText, K.JsxTextAllWhiteSpaces),
  JSXIdentifier: sameStart(K.Identifier, K.ThisKeyword),
  JSXMemberExpression: sameRange(K.PropertyAccessExpression),
  JSXNamespacedName: sameRange(K.JsxNamespacedName),

  ObjectPattern: sameStart(K.ObjectBindingPattern, K.ObjectLiteralExpression),
  ArrayPattern: sameStart(K.ArrayBindingPattern, K.ArrayLiteralExpression),
  RestElement: sameRange(
    K.Parameter,
    K.BindingElement,
    K.SpreadElement,
    K.SpreadAssignment,
  ),
  AssignmentPattern: sameRange(
    K.Parameter,
    K.BindingElement,
    K.BinaryExpression,
  ),

  TSTypeReference: sameRange(K.TypeReference),
  TSQualifiedName: sameRange(K.QualifiedName),
  TSClassImplements: sameRange(K.ExpressionWithTypeArguments),
  TSInterfaceHeritage: sameRange(K.ExpressionWithTypeArguments),
  TSUnionType: sameRange(K.UnionType),
  TSIntersectionType: sameRange(K.IntersectionType),
  TSArrayType: sameRange(K.ArrayType),
  TSTupleType: sameRange(K.TupleType),
  TSNamedTupleMember: sameRange(K.NamedTupleMember),
  TSOptionalType: sameRange(K.OptionalType),
  TSRestType: sameRange(K.RestType, K.NamedTupleMember),
  TSTypeLiteral: sameRange(K.TypeLiteral),
  TSFunctionType: sameRange(K.FunctionType),
  TSConstructorType: sameRange(K.ConstructorType),
  TSTypeOperator: sameRange(K.TypeOperator),
  TSIndexedAccessType: sameRange(K.IndexedAccessType),
  TSConditionalType: sameRange(K.ConditionalType),
  TSInferType: sameRange(K.InferType),
  TSMappedType: sameRange(K.MappedType),
  TSTemplateLiteralType: sameRange(K.TemplateLiteralType),
  TSImportType: sameRange(K.ImportType),
  TSThisType: sameRange(K.ThisType),
  TSTypePredicate: sameRange(K.TypePredicate),
  TSTypeParameter: sameRange(K.TypeParameter),
  TSLiteralType: sameRange(K.LiteralType),
  TSNullKeyword: sameRange(K.LiteralType),
  TSTypeQuery: sameRange(K.TypeQuery, K.ImportType),
  TSAnyKeyword: sameRange(K.AnyKeyword),
  TSBigIntKeyword: sameRange(K.BigIntKeyword),
  TSBooleanKeyword: sameRange(K.BooleanKeyword),
  TSIntrinsicKeyword: sameRange(K.IntrinsicKeyword),
  TSNeverKeyword: sameRange(K.NeverKeyword),
  TSNumberKeyword: sameRange(K.NumberKeyword),
  TSObjectKeyword: sameRange(K.ObjectKeyword),
  TSStringKeyword: sameRange(K.StringKeyword),
  TSSymbolKeyword: sameRange(K.SymbolKeyword),
  TSUndefinedKeyword: sameRange(K.UndefinedKeyword),
  TSUnknownKeyword: sameRange(K.UnknownKeyword),
  TSVoidKeyword: sameRange(K.VoidKeyword),

  FunctionDeclaration: rangeFromExportOrDecorator(K.FunctionDeclaration),
  TSDeclareFunction: rangeFromExportOrDecorator(K.FunctionDeclaration),
  ClassDeclaration: rangeFromExportOrDecorator(K.ClassDeclaration),
  TSInterfaceDeclaration: rangeFromExportOrDecorator(K.InterfaceDeclaration),
  TSTypeAliasDeclaration: rangeFromExportOrDecorator(K.TypeAliasDeclaration),
  TSEnumDeclaration: rangeFromExportOrDecorator(K.EnumDeclaration),
  TSModuleDeclaration: rangeFromExportOrDecorator(K.ModuleDeclaration),
  VariableDeclarator: sameRange(K.VariableDeclaration),
  MethodDefinition: sameRange(
    K.MethodDeclaration,
    K.Constructor,
    K.GetAccessor,
    K.SetAccessor,
  ),
  TSAbstractMethodDefinition: sameRange(
    K.MethodDeclaration,
    K.Constructor,
    K.GetAccessor,
    K.SetAccessor,
  ),
  PropertyDefinition: sameRange(K.PropertyDeclaration),
  TSAbstractPropertyDefinition: sameRange(K.PropertyDeclaration),
  AccessorProperty: sameRange(K.PropertyDeclaration),
  TSAbstractAccessorProperty: sameRange(K.PropertyDeclaration),
  StaticBlock: sameRange(K.ClassStaticBlockDeclaration),
  TSParameterProperty: sameRange(K.Parameter),
  TSEnumMember: sameRange(K.EnumMember),
  TSPropertySignature: sameRange(K.PropertySignature),
  TSMethodSignature: sameRange(K.MethodSignature, K.GetAccessor, K.SetAccessor),
  TSIndexSignature: sameRange(K.IndexSignature),
  TSCallSignatureDeclaration: sameRange(K.CallSignature),
  TSConstructSignatureDeclaration: sameRange(K.ConstructSignature),
} satisfies { [T in ESTree.Node["type"]]?: Entry };

const entryOf = (type: ESTree.Node["type"]): Entry | undefined =>
  (table as Partial<Record<ESTree.Node["type"], Entry>>)[type];

// TS has no node for a method's function: the method itself stands for it.
const methodOf = (node: ESTree.Node): ESTree.Node | undefined => {
  if (
    node.type !== "FunctionExpression" &&
    node.type !== "TSEmptyBodyFunctionExpression"
  ) {
    return undefined;
  }
  const parent = node.parent;
  if (
    (parent.type === "MethodDefinition" ||
      parent.type === "TSAbstractMethodDefinition") &&
    parent.value === node
  ) {
    return parent;
  }
  if (
    parent.type === "Property" &&
    (parent.method || parent.kind !== "init") &&
    parent.value === node
  ) {
    return parent;
  }
  return undefined;
};

const declarationStart = (node: ESTree.Node): number => {
  const starts = [node.range[0]];
  const parent = node.parent;
  if (
    parent &&
    (parent.type === "ExportNamedDeclaration" ||
      parent.type === "ExportDefaultDeclaration") &&
    parent.declaration === node
  ) {
    starts.push(parent.range[0]);
  }
  if ("decorators" in node && node.decorators) {
    starts.push(...node.decorators.map((decorator) => decorator.range[0]));
  }
  return Math.min(...starts);
};

// Starts skip leading trivia, like ESTree ranges, and both sides count UTF-16
// code units.
export const createNodeMap = (
  sourceFile: SourceFile,
): ((node: ESTree.Node) => Node | undefined) => {
  const byStart = new Map<number, Node[]>();
  const visit = (node: Node): void => {
    const start = node.getStart(sourceFile);
    const nodes = byStart.get(start);
    if (nodes) nodes.push(node);
    else byStart.set(start, [node]);
    node.forEachChild(visit);
  };
  sourceFile.forEachChild(visit);

  const tsNodeOf = (node: ESTree.Node): Node | undefined => {
    const method = methodOf(node);
    if (method) return tsNodeOf(method);
    const entry = entryOf(node.type);
    if (!entry) return undefined;
    const start =
      entry.match === "rangeFromExportOrDecorator"
        ? declarationStart(node)
        : node.range[0];
    return byStart
      .get(start)
      ?.find(
        (candidate) =>
          entry.kinds.includes(candidate.kind) &&
          (entry.match === "sameStart" || candidate.end === node.range[1]),
      );
  };
  return tsNodeOf;
};
