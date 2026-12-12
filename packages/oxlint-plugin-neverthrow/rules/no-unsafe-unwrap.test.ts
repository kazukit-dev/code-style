import { RuleTester } from "oxlint/plugins-dev";
import { describe, it } from "vitest";

import rule from "./no-unsafe-unwrap.ts";

RuleTester.describe = describe;
RuleTester.it = it;

const ruleTester = new RuleTester({
  languageOptions: { parserOptions: { lang: "ts" } },
});

ruleTester.run("no-unsafe-unwrap", rule, {
  valid: [
    { name: "unwrapOr は許可される", code: "result.unwrapOr(0);" },
    { name: "match は許可される", code: "result.match(onOk, onErr);" },
    { name: "andThen は許可される", code: "result.andThen(next);" },
    {
      name: "同名のローカル変数は対象外",
      code: "const _unsafeUnwrap = () => 0; _unsafeUnwrap();",
    },
    {
      name: "同名の変数を計算プロパティに使ったアクセスは対象外",
      code: "const key = '_unsafeUnwrap'; result[key]();",
    },
  ],
  invalid: [
    {
      name: "_unsafeUnwrap の呼び出しを報告する",
      code: "result._unsafeUnwrap();",
      errors: [
        { messageId: "unsafeUnwrap", data: { method: "_unsafeUnwrap" } },
      ],
    },
    {
      name: "_unsafeUnwrapErr の呼び出しを報告する",
      code: "result._unsafeUnwrapErr();",
      errors: [
        { messageId: "unsafeUnwrap", data: { method: "_unsafeUnwrapErr" } },
      ],
    },
    {
      name: "await した ResultAsync に対する呼び出しを報告する",
      code: "const value = (await resultAsync)._unsafeUnwrap();",
      errors: [
        { messageId: "unsafeUnwrap", data: { method: "_unsafeUnwrap" } },
      ],
    },
    {
      name: "文字列リテラルの計算プロパティによる呼び出しを報告する",
      code: "result['_unsafeUnwrap']();",
      errors: [
        { messageId: "unsafeUnwrap", data: { method: "_unsafeUnwrap" } },
      ],
    },
    {
      name: "呼び出さずにメソッドを参照するだけでも報告する",
      code: "const unwrap = result._unsafeUnwrap;",
      errors: [
        { messageId: "unsafeUnwrap", data: { method: "_unsafeUnwrap" } },
      ],
    },
    {
      name: "オプショナルチェーンによる呼び出しを報告する",
      code: "result?._unsafeUnwrap();",
      errors: [
        { messageId: "unsafeUnwrap", data: { method: "_unsafeUnwrap" } },
      ],
    },
    {
      name: "メソッドチェーンの途中にあっても報告する",
      code: "const value = getResult().map(double)._unsafeUnwrap();",
      errors: [
        { messageId: "unsafeUnwrap", data: { method: "_unsafeUnwrap" } },
      ],
    },
  ],
});
