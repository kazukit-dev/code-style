import { RuleTester } from "oxlint/plugins-dev";
import { describe, it } from "vitest";

import { onDisk } from "../test-support/fixtures.ts";
import rule from "./no-unused-return-type-member.ts";

RuleTester.describe = describe;
RuleTester.it = it;

const ruleTester = new RuleTester({
  languageOptions: { parserOptions: { lang: "ts" } },
});

const unused = (member: string) => ({
  messageId: "unusedMember",
  data: { member },
});

ruleTester.run("no-unused-return-type-member", rule, {
  valid: onDisk([
    {
      name: "条件式で両方のメンバーを返す関数は報告しない",
      code: 'function baz(flag: boolean): string | number { return flag ? "hello" : 123; }',
    },
    {
      name: "union でない戻り値の型はリテラル型まで狭めなくてよい",
      code: 'function qux(): string { return "hello"; }',
    },
    {
      name: "別々の return で両方のメンバーを返す関数は報告しない",
      code: `function f(flag: boolean): string | null {
  if (flag) return "hello";
  return null;
}`,
    },
    {
      name: "戻り値の型を注釈していない関数は対象外",
      code: 'function f() { return "hello"; }',
    },
    {
      name: "async 関数で両方のメンバーを返す場合は報告しない",
      code: `async function f(flag: boolean): Promise<string | null> {
  if (flag) return "hello";
  return null;
}`,
    },
    {
      name: "async 関数で Promise を返す return も中身の型で判定する",
      code: `async function f(p: Promise<string>, flag: boolean): Promise<string | null> {
  if (flag) return p;
  return null;
}`,
    },
    {
      name: "return true と return false を両方持つ boolean は報告しない",
      code: `function f(x: number): boolean {
  if (x > 0) return true;
  return false;
}`,
    },
    {
      name: "any を返す関数は報告しない",
      code: "function f(x: any): string | null { return x; }",
    },
    {
      name: "型パラメーターを含む戻り値の型は対象外",
      code: "function f<T>(x: T): T | null { return x; }",
    },
    {
      name: "クラスの型パラメーターを含む戻り値の型は対象外",
      code: `class Box<T> {
  constructor(private value: T) {}
  get(): T | null { return this.value; }
}`,
    },
    {
      name: "ジェネレーターは対象外",
      code: `function* g(): Iterator<number, void, undefined> | undefined {
  yield 1;
  return;
}`,
    },
    {
      name: "どのメンバー単独にも代入できない型を返す関数は報告しない",
      code: `type A = { done: false; value: number };
type B = { done: true; value: number };
function f(x: { done: boolean; value: number }): A | B { return x; }`,
    },
    {
      name: "オーバーロードの実装は対象外",
      code: `function f(x: string): string | number;
function f(x: string): string | number { return String(x); }`,
    },
    {
      name: "末尾に到達しうる関数は undefined を返すものとして扱う",
      code: `function f(flag: boolean): string | undefined {
  if (flag) return "hello";
}`,
    },
    {
      name: "ジェネリックな関数の呼び出しは、推論された型で判定する",
      code: `declare function pick<T>(a: T, b: T): T;
function f(a: string, b: string | null): string | null { return pick(a, b); }`,
    },
    {
      name: "async 関数で thenable を返す関数は報告しない",
      code: `interface Thenable { then(onfulfilled: (value: string) => unknown): unknown; }
async function f(p: Thenable): Promise<string | Thenable> { return p; }`,
    },
    {
      name: "async 関数で Promise という名前の thenable でない型は、解決せずにそのまま返す型として扱う",
      code: `namespace Lib { export class Promise<T> { constructor(public value: T) {} } }
async function f(p: Lib.Promise<string>, flag: boolean): Promise<string | Lib.Promise<string>> {
  if (flag) return "a";
  return p;
}`,
    },
    {
      name: "async 関数で Promise という名前の独自の thenable を返す関数は報告しない",
      code: `namespace Lib {
  export interface Promise<T> { value: T; then(onfulfilled: (value: number) => unknown): unknown; }
}
async function f(p: Lib.Promise<string>): Promise<string | number> { return p; }`,
    },
    {
      name: "async 関数で入れ子の Promise は最後まで解決する",
      code: `async function f(p: Promise<Promise<string>>, o: object, flag: boolean): Promise<string | object> {
  if (flag) return o;
  return p;
}`,
    },
    {
      name: "型アサーションは、アサーションの型で判定する",
      code: "function f(): string | null { return null as string | null; }",
    },
    {
      name: "型アサーションと別の return の両方で判定する",
      code: `function f(flag: boolean): string | null {
  if (flag) return "a";
  return null as string | null;
}`,
    },
    {
      name: "?? の結果の型で判定する",
      code: "function f(s: string | undefined): string | null { return s ?? null; }",
    },
  ]),
  invalid: onDisk([
    {
      name: "返していない number を報告する",
      code: 'function foo(): string | number { return "hello"; }',
      errors: [unused("number")],
    },
    {
      name: "返していない null を報告する",
      code: 'function bar(): string | null { return "hello"; }',
      errors: [unused("null")],
    },
    {
      name: "async 関数で返していない null を報告する",
      code: 'async function f(): Promise<string | null> { return "hello"; }',
      errors: [unused("null")],
    },
    {
      name: "アロー関数の式本体で返していないメンバーを報告する",
      code: 'const f = (): string | null => "hello";',
      errors: [unused("null")],
    },
    {
      name: "メソッドで返していないメンバーを報告する",
      code: 'class C { m(): string | null { return "hello"; } }',
      errors: [unused("null")],
    },
    {
      name: "return true だけの boolean | null では null だけを報告する",
      code: "function f(): boolean | null { return true; }",
      errors: [unused("null")],
    },
    {
      name: "enum のメンバーを 1 つだけ返しても enum は報告しない",
      code: `enum Color { Red, Blue }
function f(): Color | null { return Color.Red; }`,
      errors: [unused("null")],
    },
    {
      name: "型エイリアスを経由した union でも報告する",
      code: `type Value = string | number;
function f(): Value { return 1; }`,
      errors: [unused("string")],
    },
    {
      name: "入れ子の関数の return は外側の関数の return に数えない",
      code: `function outer(): string | null {
  const inner = () => { return null; };
  inner();
  return "hello";
}`,
      errors: [unused("null")],
    },
    {
      name: "?? の左辺の null は返す型に含めない",
      code: "function f(s: string | null): string | number | null { return s ?? 0; }",
      errors: [unused("null")],
    },
    {
      name: "ジェネリックな関数に比較式を渡した呼び出しの結果は boolean として判定する",
      code: `function id<T>(x: T): T { return x; }
function f(s: string): string | boolean { return id(s === "a"); }`,
      errors: [unused("string")],
    },
    {
      name: "オーバーロードされた関数に比較式を渡した呼び出しの結果は、解決されたシグネチャで判定する",
      code: `declare function ov(x: string): string;
declare function ov(x: boolean): boolean;
function f(s: string): string | boolean { return ov(s === "a"); }`,
      errors: [unused("string")],
    },
    {
      name: "?? の右辺だけの型で number が不要と分かる",
      code: 'function f(s: string | undefined): string | number { return s ?? "x"; }',
      errors: [unused("number")],
    },
    {
      name: "比較式は boolean として判定する",
      code: "function f(x: number): string | boolean { return x > 1; }",
      errors: [unused("string")],
    },
    {
      name: "コールバックのアロー関数も判定する",
      code: 'const xs = [1].map((n): string | null => "a");',
      errors: [unused("null")],
    },
    {
      name: "export default のアロー関数も判定する",
      code: 'export default (): string | null => "a";',
      errors: [unused("null")],
    },
    {
      name: "型注釈付きの変数に代入したアロー関数も、アロー関数の注釈で判定する",
      code: 'const f: () => string | null = (): string | null => "a";',
      errors: [unused("null")],
    },
    {
      name: "getter も判定する",
      code: 'class C { get g(): string | null { return "a"; } }',
      errors: [unused("null")],
    },
    {
      name: "保存前の内容は、ディスクではなくその内容の型で判定する",
      code: 'function f(): string | number { return "hello"; }',
      diskCode: "function f(): string | number { return 1234567; }",
      errors: [unused("number")],
    },
    {
      name: "日本語や絵文字の後ろにあるノードも対応がずれない",
      code: `const 名前 = "テスト😀🎉";
function f(フラグ: boolean): string | null { return フラグ ? "あ😀" : "い"; }`,
      errors: [unused("null")],
    },
  ]),
});
