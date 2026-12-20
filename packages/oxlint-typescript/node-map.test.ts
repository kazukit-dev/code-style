import { RuleTester } from "oxlint/plugins-dev";
import { formatSyntaxKind } from "typescript/ast";
import { describe, it } from "vitest";

import { onDisk } from "./test-support/fixtures.ts";
import { probeRule } from "./test-support/probe-rule.ts";

RuleTester.describe = describe;
RuleTester.it = it;

const ruleTester = new RuleTester({
  languageOptions: { parserOptions: { lang: "ts" } },
});

const showKind = probeRule(({ tsNodeOf }, node) => {
  const tsNode = tsNodeOf(node);
  return tsNode ? formatSyntaxKind(tsNode.kind) : "なし";
});

ruleTester.run("tsNodeOf が返すノードの種類", showKind, {
  valid: [],
  invalid: onDisk([
    {
      name: "型参照の型名は識別子に対応する",
      code: "type Foo = { a: 1 };\nlet x: Foo;",
      options: [{ selector: "TSTypeReference > Identifier" }],
      errors: [{ message: "Identifier" }],
    },
    {
      name: "型参照そのものは型参照に対応する",
      code: "type Foo = { a: 1 };\nlet x: Foo;",
      options: [{ selector: "TSTypeReference" }],
      errors: [{ message: "TypeReference" }],
    },
    {
      name: "export した関数宣言は関数宣言に対応する",
      code: "export function g() {}",
      options: [{ selector: "FunctionDeclaration" }],
      errors: [{ message: "FunctionDeclaration" }],
    },
    {
      name: "export default の async 関数は関数宣言に対応する",
      code: "export default async function () {}",
      options: [{ selector: "FunctionDeclaration" }],
      errors: [{ message: "FunctionDeclaration" }],
    },
    {
      name: "export declare の関数は関数宣言に対応する",
      code: "export declare function g(): void;",
      options: [{ selector: "TSDeclareFunction" }],
      errors: [{ message: "FunctionDeclaration" }],
    },
    {
      name: "export default のクラスはクラス宣言に対応する",
      code: "export default class {}",
      options: [{ selector: "ClassDeclaration" }],
      errors: [{ message: "ClassDeclaration" }],
    },
    {
      name: "export の前にデコレーターがあるクラスはクラス宣言に対応する",
      code: "declare const dec: any;\n@dec export class A {}",
      options: [{ selector: "ClassDeclaration" }],
      errors: [{ message: "ClassDeclaration" }],
    },
    {
      name: "export の後にデコレーターがあるクラスはクラス宣言に対応する",
      code: "declare const dec: any;\nexport @dec class A {}",
      options: [{ selector: "ClassDeclaration" }],
      errors: [{ message: "ClassDeclaration" }],
    },
    {
      name: "export したインターフェースはインターフェース宣言に対応する",
      code: "export interface I {}",
      options: [{ selector: "TSInterfaceDeclaration" }],
      errors: [{ message: "InterfaceDeclaration" }],
    },
    {
      name: "export default のアロー関数はアロー関数に対応する",
      code: "export default () => 1;",
      options: [{ selector: "ArrowFunctionExpression" }],
      errors: [{ message: "ArrowFunction" }],
    },
    {
      name: "型注釈つきの変数名は識別子に対応する",
      code: "let x: number = 1;",
      options: [{ selector: "VariableDeclarator > Identifier" }],
      errors: [{ message: "Identifier" }],
    },
    {
      name: "省略可能な引数名は識別子に対応する",
      code: "function f(x?: number) {}",
      options: [{ selector: "FunctionDeclaration > Identifier[name='x']" }],
      errors: [{ message: "Identifier" }],
    },
    {
      name: "分割代入の引数はオブジェクトの束縛パターンに対応する",
      code: "function f({ a }: { a: number }) {}",
      options: [{ selector: "ObjectPattern" }],
      errors: [{ message: "ObjectBindingPattern" }],
    },
    {
      name: "配列の分割代入の引数は配列の束縛パターンに対応する",
      code: "function f([a]: number[]) {}",
      options: [{ selector: "ArrayPattern" }],
      errors: [{ message: "ArrayBindingPattern" }],
    },
    {
      name: "JSDoc つきの関数宣言は関数宣言に対応する",
      code: "/** doc */\nfunction f() {}",
      options: [{ selector: "FunctionDeclaration" }],
      errors: [{ message: "FunctionDeclaration" }],
    },
    {
      name: "クラスのメソッドの関数式はメソッド宣言に対応する",
      code: "class C {\n  m() {}\n}",
      options: [{ selector: "MethodDefinition > FunctionExpression" }],
      errors: [{ message: "MethodDeclaration" }],
    },
    {
      name: "getter の関数式は get アクセサーに対応する",
      code: "class C {\n  get g() {\n    return 1;\n  }\n}",
      options: [{ selector: "MethodDefinition > FunctionExpression" }],
      errors: [{ message: "GetAccessor" }],
    },
    {
      name: "abstract メソッドの関数式はメソッド宣言に対応する",
      code: "abstract class C {\n  abstract m(): void;\n}",
      options: [
        {
          selector:
            "TSAbstractMethodDefinition > TSEmptyBodyFunctionExpression",
        },
      ],
      errors: [{ message: "MethodDeclaration" }],
    },
    {
      name: "オブジェクトのメソッドの関数式はメソッド宣言に対応する",
      code: "const o = { m() {} };",
      options: [{ selector: "Property > FunctionExpression" }],
      errors: [{ message: "MethodDeclaration" }],
    },
    {
      name: "オブジェクトのプロパティに置いた関数式は関数式に対応する",
      code: "const o = { m: function () {} };",
      options: [{ selector: "Property > FunctionExpression" }],
      errors: [{ message: "FunctionExpression" }],
    },
    {
      name: "単項式は前置の単項式に対応する",
      code: "declare let n: number;\n-n;",
      options: [{ selector: "UnaryExpression" }],
      errors: [{ message: "PrefixUnaryExpression" }],
    },
    {
      name: "typeof 式は typeof 式に対応する",
      code: "declare let n: number;\ntypeof n;",
      options: [{ selector: "UnaryExpression" }],
      errors: [{ message: "TypeOfExpression" }],
    },
    {
      name: "後置の更新式は後置の単項式に対応する",
      code: "let n = 0;\nn++;",
      options: [{ selector: "UpdateExpression" }],
      errors: [{ message: "PostfixUnaryExpression" }],
    },
    {
      name: "カンマ式は二項式に対応する",
      code: "let a = 0;\nlet b = 0;\na, b;",
      options: [{ selector: "SequenceExpression" }],
      errors: [{ message: "BinaryExpression" }],
    },
    {
      name: "リテラル型はリテラル型に対応する",
      code: 'let x: "a";',
      options: [{ selector: "TSLiteralType" }],
      errors: [{ message: "LiteralType" }],
    },
    {
      name: "リテラル型の中のリテラルは文字列リテラルに対応する",
      code: 'let x: "a";',
      options: [{ selector: "TSLiteralType > Literal" }],
      errors: [{ message: "StringLiteral" }],
    },
    {
      name: "null 型はリテラル型に対応する",
      code: "let x: null;",
      options: [{ selector: "TSNullKeyword" }],
      errors: [{ message: "LiteralType" }],
    },
    {
      name: "キーワード型はキーワードに対応する",
      code: "let x: string;",
      options: [{ selector: "TSStringKeyword" }],
      errors: [{ message: "StringKeyword" }],
    },
    {
      name: "自己終了の JSX 要素は自己終了の JSX 要素に対応する",
      code: "const e = <div />;",
      ext: "tsx",
      options: [{ selector: "JSXElement" }],
      errors: [{ message: "JsxSelfClosingElement" }],
    },
    {
      name: "自己終了でない JSX の開始タグは JSX の開始タグに対応する",
      code: "const e = <div></div>;",
      ext: "tsx",
      options: [{ selector: "JSXOpeningElement" }],
      errors: [{ message: "JsxOpeningElement" }],
    },
    {
      name: "既定値つきの分割代入のプロパティは束縛要素に対応する",
      code: "declare const o: { a?: number };\nconst { a = 1 } = o;",
      options: [{ selector: "ObjectPattern > Property" }],
      errors: [{ message: "BindingElement" }],
    },
    {
      name: "rest 引数は引数に対応する",
      code: "function f(...xs: number[]) {}",
      options: [{ selector: "RestElement" }],
      errors: [{ message: "Parameter" }],
    },
    {
      name: "分割代入の式のオブジェクトパターンはオブジェクトリテラルに対応する",
      code: "declare const o: { c: number };\nlet c: number;\n({ c } = o);",
      options: [{ selector: "ObjectPattern" }],
      errors: [{ message: "ObjectLiteralExpression" }],
    },
    {
      name: "名前つきのタプルの rest 要素は名前つきのタプル要素に対応する",
      code: "type T = [...rest: number[]];",
      options: [{ selector: "TSRestType" }],
      errors: [{ message: "NamedTupleMember" }],
    },
    {
      name: "import 型の typeof は import 型に対応する",
      code: 'type T = typeof import("./case.ts");',
      options: [{ selector: "TSTypeQuery" }],
      errors: [{ message: "ImportType" }],
    },
    {
      name: "クラスの implements 句の型は型参照に対応する",
      code: "interface I {}\nclass C implements I {}",
      options: [{ selector: "TSClassImplements" }],
      errors: [{ message: "TypeReference" }],
    },
    {
      name: "インターフェースの extends 句の型は型参照に対応する",
      code: "interface I {}\ninterface J extends I {}",
      options: [{ selector: "TSInterfaceHeritage" }],
      errors: [{ message: "TypeReference" }],
    },
    {
      name: "implements 句の名前空間つきの名前は修飾名に対応する",
      code: "declare namespace N { interface I {} }\nclass C implements N.I {}",
      options: [{ selector: "MemberExpression" }],
      errors: [{ message: "QualifiedName" }],
    },
    {
      name: "変数の宣言子は変数宣言に対応する",
      code: "let x = 1;",
      options: [{ selector: "VariableDeclarator" }],
      errors: [{ message: "VariableDeclaration" }],
    },
    {
      name: "式文は対応しない",
      code: "declare function f(): number;\nf()",
      options: [{ selector: "ExpressionStatement" }],
      errors: [{ message: "なし" }],
    },
    {
      name: "型注釈は対応しない",
      code: "let x: number;",
      options: [{ selector: "TSTypeAnnotation" }],
      errors: [{ message: "なし" }],
    },
    {
      name: "クラス本体は対応しない",
      code: "class C {}",
      options: [{ selector: "ClassBody" }],
      errors: [{ message: "なし" }],
    },
    {
      name: "コンストラクターのキーは対応しない",
      code: "class C {\n  constructor() {}\n}",
      options: [{ selector: "MethodDefinition > Identifier" }],
      errors: [{ message: "なし" }],
    },
  ]),
});

const showKindAndType = probeRule(
  ({ tsNodeOf, getTypeAtLocation, checker }, node) => {
    const tsNode = tsNodeOf(node);
    const type = getTypeAtLocation(node);
    return tsNode && type
      ? `${formatSyntaxKind(tsNode.kind)}: ${checker.typeToString(type)}`
      : "なし";
  },
);

ruleTester.run("tsNodeOf が返すノードとその型", showKindAndType, {
  valid: [],
  invalid: onDisk([
    {
      name: "セミコロンのない式文の呼び出し式は、呼び出しに対応し、型は戻り値の型になる",
      code: "declare function f(): number;\nf()",
      options: [{ selector: "CallExpression" }],
      errors: [{ message: "CallExpression: number" }],
    },
    {
      name: "括弧で囲んだ式は中の式に対応する",
      code: "declare function f(): number;\n(f());",
      options: [{ selector: "CallExpression" }],
      errors: [{ message: "CallExpression: number" }],
    },
    {
      name: "オプショナルチェーンは一番外側のアクセスに対応する",
      code: "declare const a: { b?: { c: number } } | undefined;\na?.b?.c;",
      options: [{ selector: "ChainExpression" }],
      errors: [{ message: "PropertyAccessExpression: number | undefined" }],
    },
    {
      name: "オプショナルチェーンの一番外側のメンバー式も一番外側のアクセスに対応する",
      code: "declare const a: { b?: { c: number } } | undefined;\na?.b?.c;",
      options: [{ selector: "ChainExpression > MemberExpression" }],
      errors: [{ message: "PropertyAccessExpression: number | undefined" }],
    },
  ]),
});
