import { RuleTester } from "oxlint/plugins-dev";
import { TypeFlags } from "typescript/unstable/sync";
import { describe, it } from "vitest";

import { onDisk } from "./test-support/fixtures.ts";
import { probeRule } from "./test-support/probe-rule.ts";
import { isTypeFlagSet, unionTypeParts } from "./type-utils.ts";

RuleTester.describe = describe;
RuleTester.it = it;

const ruleTester = new RuleTester({
  languageOptions: { parserOptions: { lang: "ts" } },
});

const showUnionTypeParts = probeRule(({ getTypeAtLocation, checker }, node) => {
  const type = getTypeAtLocation(node);
  return type
    ? unionTypeParts(type)
        .map((part) => checker.typeToString(part))
        .toSorted()
        .join(", ")
    : "型なし";
});

ruleTester.run("unionTypeParts", showUnionTypeParts, {
  valid: [],
  invalid: onDisk([
    {
      name: "union の各メンバーを返す",
      code: "declare const value: string | number; value;",
      options: [{ selector: "ExpressionStatement > Identifier" }],
      errors: [{ message: "number, string" }],
    },
    {
      name: "union でなければその型だけを返す",
      code: "declare const value: string; value;",
      options: [{ selector: "ExpressionStatement > Identifier" }],
      errors: [{ message: "string" }],
    },
    {
      name: "boolean は false と true に分かれる",
      code: "declare const value: boolean; value;",
      options: [{ selector: "ExpressionStatement > Identifier" }],
      errors: [{ message: "false, true" }],
    },
  ]),
});

const showIsStringLike = probeRule(({ getTypeAtLocation }, node) => {
  const type = getTypeAtLocation(node);
  return type ? String(isTypeFlagSet(type, TypeFlags.StringLike)) : "型なし";
});

ruleTester.run("isTypeFlagSet", showIsStringLike, {
  valid: [],
  invalid: onDisk([
    {
      name: "isTypeFlagSet は型が持つフラグを true と判定する",
      code: 'declare const value: "a"; value;',
      options: [{ selector: "ExpressionStatement > Identifier" }],
      errors: [{ message: "true" }],
    },
    {
      name: "isTypeFlagSet は型が持たないフラグを false と判定する",
      code: "declare const value: number; value;",
      options: [{ selector: "ExpressionStatement > Identifier" }],
      errors: [{ message: "false" }],
    },
  ]),
});
