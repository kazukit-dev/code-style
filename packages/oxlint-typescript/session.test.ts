/// <reference types="node" />
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { defineRule } from "@oxlint/plugins";
import type { ESTree } from "@oxlint/plugins";
import { RuleTester } from "oxlint/plugins-dev";
import { afterAll, beforeAll, describe, it } from "vitest";

import { getTypeServices } from "./session.ts";
import { probeRule } from "./test-support/probe-rule.ts";

RuleTester.describe = describe;
RuleTester.it = it;

const ruleTester = new RuleTester({
  languageOptions: { parserOptions: { lang: "ts" } },
});

const showType = probeRule(({ getTypeAtLocation, checker }, node) => {
  const type = getTypeAtLocation(node);
  return type ? checker.typeToString(type) : "型なし";
});

const options = [{ selector: "ExpressionStatement > Identifier" }];

const root = mkdtempSync(join(tmpdir(), "oxlint-typescript-session-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

// A directory with its own tsconfig.json, so each scenario has its own project.
const project = (name: string): string => {
  const dir = join(root, name);
  mkdirSync(dir);
  writeFileSync(
    join(dir, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: { strict: true, target: "es2022", module: "esnext" },
      include: ["*.ts"],
    }),
  );
  return dir;
};

// Vitest moves between tests in microtasks. A later lint run or language
// server check starts in a later event loop turn, which is when the session
// looks at the disk again.
const nextLintRun = () => new Promise((resolve) => setImmediate(resolve));

const observe = (testCase: {
  name: string;
  filename: string;
  code: string;
  cwd?: string;
  settings?: RuleTester.ValidTestCase["settings"];
  type: string;
}) => {
  const { type, settings, ...rest } = testCase;
  ruleTester.run("session", showType, {
    valid: [],
    invalid: [
      {
        ...rest,
        ...(settings ? { settings } : {}),
        options,
        errors: [{ message: type }],
      },
    ],
  });
};

// Each step lints the file once more in the same process, after `save` has
// written the files to disk.
const observeInSteps = (
  title: string,
  steps: {
    name: string;
    save: Record<string, string>;
    filename: string;
    code: string;
    settings?: RuleTester.ValidTestCase["settings"];
    type: string;
  }[],
) => {
  describe(`${title}`, () => {
    for (const { save, ...step } of steps) {
      describe(`${step.name}`, () => {
        beforeAll(async () => {
          for (const [file, content] of Object.entries(save)) {
            writeFileSync(file, content);
          }
          await nextLintRun();
        });
        observe(step);
      });
    }
  });
};

// The session starts its TypeScript process on the first call in the test
// file, and this case needs to make that first call.
{
  const dir = project("first-file");
  const main = join(dir, "main.ts");
  const code = "declare const v: string;\nv;\n";
  writeFileSync(main, code);
  // Two rules that each get the services in create() and use them in their
  // visitors, as oxlint runs every rule's create() before visiting nodes.
  const twoRules = defineRule({
    meta: { messages: { probe: "{{value}}" } },
    create(context) {
      const first = getTypeServices(context);
      getTypeServices(context);
      return {
        "ExpressionStatement > Identifier": (node: ESTree.Node) => {
          const type = first?.getTypeAtLocation(node);
          context.report({
            messageId: "probe",
            data: {
              value:
                first && type ? first.checker.typeToString(type) : "型なし",
            },
            node,
          });
        },
      };
    },
  });
  ruleTester.run("session", twoRules, {
    valid: [],
    invalid: [
      {
        name: "最初のファイルで2回受け取ったうち、1回目の services でも型を返す",
        code,
        filename: main,
        errors: [{ message: "string" }],
      },
    ],
  });
}

{
  const dir = project("same-position");
  const main = join(dir, "main.ts");
  const observing = (name: string) => `declare const a: string;
declare const b: number;
${name};
`;
  observeInSteps(
    "同じ位置の式を型の違う式に変えて保存すると、変更後の型を返す",
    [
      {
        name: "a; では string",
        save: { [main]: observing("a") },
        filename: main,
        code: observing("a"),
        type: "string",
      },
      {
        name: "b; に変えて保存すると number",
        save: { [main]: observing("b") },
        filename: main,
        code: observing("b"),
        type: "number",
      },
    ],
  );
}

{
  const dir = project("dependency");
  const main = join(dir, "main.ts");
  const dep = join(dir, "dep.ts");
  const code = `import type { V } from "./dep.ts";
declare const v: V;
v;
`;
  observeInSteps(
    "別ファイルで宣言された型を変えて保存すると、変更後の型を返す",
    [
      {
        name: "V が string のときは string",
        save: { [main]: code, [dep]: "export type V = string;\n" },
        filename: main,
        code,
        type: "string",
      },
      {
        name: "V を number に変えて保存すると number",
        save: { [dep]: "export type V = number;\n" },
        filename: main,
        code,
        type: "number",
      },
    ],
  );
}

{
  const dir = project("unsaved");
  const main = join(dir, "main.ts");
  const declaring = (type: string) => `declare const v: ${type};
v;
`;
  observeInSteps(
    "保存前の内容の型を返したあと、元の内容に戻すとディスクの型を返す",
    [
      {
        name: "ディスクの内容では number",
        save: { [main]: declaring("number") },
        filename: main,
        code: declaring("number"),
        type: "number",
      },
      {
        name: "保存前の内容では string",
        save: {},
        filename: main,
        code: declaring("string"),
        type: "string",
      },
      {
        name: "元の内容に戻すと number",
        save: {},
        filename: main,
        code: declaring("number"),
        type: "number",
      },
    ],
  );
}

{
  const dir = project("created");
  const first = join(dir, "first.ts");
  const second = join(dir, "second.ts");
  const firstCode = "declare const s: string;\ns;\n";
  const secondCode = "declare const n: null;\nn;\n";
  observeInSteps("あとから作ったファイルも型を返す", [
    {
      name: "最初のファイル",
      save: { [first]: firstCode },
      filename: first,
      code: firstCode,
      type: "string",
    },
    {
      name: "あとから作ったファイル",
      save: { [second]: secondCode },
      filename: second,
      code: secondCode,
      type: "null",
    },
  ]);
}

{
  const dir = project("saved-overlay");
  const main = join(dir, "main.ts");
  const dep = join(dir, "dep.ts");
  const depCode = (type: string) => `export type V = ${type};
declare const w: V;
w;
`;
  const code = `import type { V } from "./dep.ts";
declare const v: V;
v;
`;
  observeInSteps("保存前の内容は、保存したあとの依存元の型に残らない", [
    {
      name: "依存元はディスクの内容の string",
      save: { [main]: code, [dep]: depCode("string") },
      filename: main,
      code,
      type: "string",
    },
    {
      name: "依存ファイルを保存前の内容で lint すると number",
      save: {},
      filename: dep,
      code: depCode("number"),
      type: "number",
    },
    {
      name: "依存ファイルを string 型として保存すると、依存元は string",
      save: { [dep]: depCode("string") },
      filename: main,
      code,
      type: "string",
    },
  ]);
}

{
  const dir = project("discarded-overlay");
  const main = join(dir, "main.ts");
  const dep = join(dir, "dep.ts");
  const depCode = (type: string) => `export type V = ${type};
declare const w: V;
w;
`;
  const code = `import type { V } from "./dep.ts";
declare const v: V;
v;
`;
  observeInSteps("保存しなかった内容は、ほかのファイルの型に使わない", [
    {
      name: "依存ファイルを保存前の内容で lint すると number",
      save: { [main]: code, [dep]: depCode("string") },
      filename: dep,
      code: depCode("number"),
      type: "number",
    },
    {
      name: "依存元はディスクの内容の string",
      save: {},
      filename: main,
      code,
      type: "string",
    },
  ]);
}

{
  const dir = project("extends");
  const main = join(dir, "main.ts");
  const base = (target: string) =>
    JSON.stringify({
      compilerOptions: {
        strict: true,
        target: "es2022",
        module: "esnext",
        paths: { lib: [target] },
      },
    });
  const code = `import type { V } from "lib";
declare const v: V;
v;
`;
  observeInSteps("継承元の tsconfig を変えると、変更後の設定で型を返す", [
    {
      name: "継承元の paths が string 型のファイルを指すときは string",
      save: {
        [join(dir, "base.json")]: base("./lib-string.ts"),
        [join(dir, "tsconfig.json")]: JSON.stringify({
          extends: "./base.json",
          include: ["*.ts"],
        }),
        [join(dir, "lib-string.ts")]: "export type V = string;\n",
        [join(dir, "lib-number.ts")]: "export type V = number;\n",
        [main]: code,
      },
      filename: main,
      code,
      type: "string",
    },
    {
      name: "継承元だけを書き換えて number 型のファイルを指すと number",
      save: { [join(dir, "base.json")]: base("./lib-number.ts") },
      filename: main,
      code,
      type: "number",
    },
  ]);
}

{
  const dir = project("two-projects");
  const main = join(dir, "main.ts");
  const config = (name: string, target: string) => {
    const file = join(dir, `${name}.json`);
    writeFileSync(
      file,
      JSON.stringify({
        compilerOptions: {
          strict: true,
          target: "es2022",
          module: "esnext",
          paths: { lib: [target] },
        },
        include: ["main.ts", "lib-*.ts"],
      }),
    );
    return { "@kazukit/oxlint-typescript": { project: file } };
  };
  const a = config("a", "./lib-string.ts");
  const b = config("b", "./lib-number.ts");
  const code = `import type { V } from "lib";
declare const v: V;
v;
`;
  const files = {
    [join(dir, "lib-string.ts")]: "export type V = string;\n",
    [join(dir, "lib-number.ts")]: "export type V = number;\n",
    [main]: code,
  };
  observeInSteps(
    "同じファイルを別の tsconfig で lint すると、それぞれの設定で型を返す",
    [
      {
        name: "設定 A では string",
        save: files,
        filename: main,
        code,
        settings: a,
        type: "string",
      },
      {
        name: "設定 B では number",
        save: {},
        filename: main,
        code,
        settings: b,
        type: "number",
      },
      {
        name: "設定 A に戻すと string",
        save: {},
        filename: main,
        code,
        settings: a,
        type: "string",
      },
    ],
  );
}

{
  const dir = project("tsconfig-change");
  const main = join(dir, "main.ts");
  const config = (target: string) =>
    JSON.stringify({
      compilerOptions: {
        strict: true,
        target: "es2022",
        module: "esnext",
        paths: { lib: [target] },
      },
      include: ["*.ts"],
    });
  const code = `import type { V } from "lib";
declare const v: V;
v;
`;
  observeInSteps("tsconfig を変えると、変更後の設定で型を返す", [
    {
      name: "paths が string 型のファイルを指すときは string",
      save: {
        [join(dir, "tsconfig.json")]: config("./lib-string.ts"),
        [join(dir, "lib-string.ts")]: "export type V = string;\n",
        [join(dir, "lib-number.ts")]: "export type V = number;\n",
        [main]: code,
      },
      filename: main,
      code,
      type: "string",
    },
    {
      name: "paths を number 型のファイルに書き換えると number",
      save: { [join(dir, "tsconfig.json")]: config("./lib-number.ts") },
      filename: main,
      code,
      type: "number",
    },
  ]);
}

{
  const dir = project("package-extends");
  const main = join(dir, "main.ts");
  const pkg = join(dir, "node_modules", "config-pkg");
  mkdirSync(pkg, { recursive: true });
  // TypeScript reads the file named by the `tsconfig` field, not `main`.
  writeFileSync(
    join(pkg, "package.json"),
    JSON.stringify({
      name: "config-pkg",
      tsconfig: "base.json",
      main: "index.js",
    }),
  );
  writeFileSync(join(pkg, "index.js"), "module.exports = {};\n");
  const base = (target: string) =>
    JSON.stringify({
      compilerOptions: {
        strict: true,
        target: "es2022",
        module: "esnext",
        paths: { lib: [join(dir, target)] },
      },
    });
  const code = `import type { V } from "lib";
declare const v: V;
v;
`;
  observeInSteps(
    "パッケージ経由で継承した tsconfig を変えると、変更後の設定で型を返す",
    [
      {
        name: "継承先の paths が string 型のファイルを指すときは string",
        save: {
          [join(pkg, "base.json")]: base("lib-string.ts"),
          [join(dir, "tsconfig.json")]: JSON.stringify({
            extends: "config-pkg",
            include: ["*.ts"],
          }),
          [join(dir, "lib-string.ts")]: "export type V = string;\n",
          [join(dir, "lib-number.ts")]: "export type V = number;\n",
          [main]: code,
        },
        filename: main,
        code,
        type: "string",
      },
      {
        name: "package.json の tsconfig が指すファイルだけを書き換えると number",
        save: { [join(pkg, "base.json")]: base("lib-number.ts") },
        filename: main,
        code,
        type: "number",
      },
    ],
  );
}

{
  const dir = project("resolution-change");
  const main = join(dir, "main.ts");
  const code = `import type { V } from "./dep";
declare const v: V;
v;
`;
  observeInSteps(
    "優先される解決先のファイルを作ると、依存元は新しい解決先の型を返す",
    [
      {
        name: "dep.d.ts だけのときは string",
        save: {
          [join(dir, "dep.d.ts")]: "export type V = string;\n",
          [main]: code,
        },
        filename: main,
        code,
        type: "string",
      },
      {
        name: "優先される dep.ts を作ると number",
        save: { [join(dir, "dep.ts")]: "export type V = number;\n" },
        filename: main,
        code,
        type: "number",
      },
    ],
  );
}

{
  const dir = project("symlink-retarget");
  const main = join(dir, "main.ts");
  const modules = join(dir, "node_modules");
  const variant = (name: string, type: string) => {
    const pkg = join(dir, "packages", name);
    mkdirSync(pkg, { recursive: true });
    writeFileSync(
      join(pkg, "package.json"),
      JSON.stringify({ name: "lib", types: "index.d.ts" }),
    );
    writeFileSync(join(pkg, "index.d.ts"), `export type V = ${type};\n`);
    return pkg;
  };
  const stringPkg = variant("lib-string", "string");
  const numberPkg = variant("lib-number", "number");
  // Same content and mtime, so only the link itself tells the two apart.
  const sameTime = new Date("2026-01-01T00:00:00Z");
  for (const pkg of [stringPkg, numberPkg]) {
    utimesSync(join(pkg, "package.json"), sameTime, sameTime);
    utimesSync(join(pkg, "index.d.ts"), sameTime, sameTime);
  }
  mkdirSync(modules);
  const link = join(modules, "lib");
  const code = `import type { V } from "lib";
declare const v: V;
v;
`;
  describe("パッケージのリンク先を付け替えると、新しいリンク先の型を返す", () => {
    describe("string 型のパッケージにリンクしているとき", () => {
      beforeAll(async () => {
        symlinkSync(stringPkg, link, "dir");
        writeFileSync(main, code);
        await nextLintRun();
      });
      observe({ name: "string", filename: main, code, type: "string" });
    });
    describe("number 型のパッケージにリンクを付け替えたとき", () => {
      beforeAll(async () => {
        unlinkSync(link);
        symlinkSync(numberPkg, link, "dir");
        await nextLintRun();
      });
      observe({ name: "number", filename: main, code, type: "number" });
    });
  });
}

{
  const dir = join(root, "no-tsconfig");
  mkdirSync(dir);
  const main = join(dir, "main.ts");
  const code = "declare const v: string;\nv;\n";
  writeFileSync(main, code);
  describe("tsconfig が見つからないファイルでは型情報を返さない", () => {
    observe({ name: "型情報なし", filename: main, code, type: "型情報なし" });
  });
}

{
  const dir = join(root, "outside-project");
  mkdirSync(join(dir, "src"), { recursive: true });
  writeFileSync(
    join(dir, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: { strict: true, target: "es2022", module: "esnext" },
      include: ["src/*.ts"],
    }),
  );
  const outside = join(dir, "outside.ts");
  const code = "declare const v: string;\nv;\n";
  writeFileSync(outside, code);
  describe("tsconfig の include に含まれないファイルでは型情報を返さない", () => {
    observe({
      name: "型情報なし",
      filename: outside,
      code,
      type: "型情報なし",
    });
  });
}

{
  const dir = join(root, "relative-project");
  mkdirSync(join(dir, "src"), { recursive: true });
  const config = (target: string, include: string[]) =>
    JSON.stringify({
      compilerOptions: {
        strict: true,
        target: "es2022",
        module: "esnext",
        paths: { lib: [target] },
      },
      include,
    });
  writeFileSync(
    join(dir, "src", "tsconfig.json"),
    config("../lib-string.ts", ["*.ts", "../lib-*.ts"]),
  );
  writeFileSync(
    join(dir, "tsconfig.app.json"),
    config("./lib-number.ts", ["src/*.ts", "lib-*.ts"]),
  );
  writeFileSync(join(dir, "lib-string.ts"), "export type V = string;\n");
  writeFileSync(join(dir, "lib-number.ts"), "export type V = number;\n");
  const main = join(dir, "src", "main.ts");
  const code = `import type { V } from "lib";
declare const v: V;
v;
`;
  writeFileSync(main, code);
  describe("project の相対パスは、lint するファイルではなく cwd を基準に解決する", () => {
    observe({
      name: "cwd にある tsconfig.app.json の paths で number",
      filename: main,
      code,
      cwd: dir,
      settings: {
        "@kazukit/oxlint-typescript": { project: "./tsconfig.app.json" },
      },
      type: "number",
    });
  });
}

{
  const dir = project("non-string-project");
  const main = join(dir, "main.ts");
  const code = "declare const v: string;\nv;\n";
  writeFileSync(main, code);
  describe("project が文字列でなければ、最も近い tsconfig.json を使う", () => {
    observe({
      name: "project が true でも string",
      filename: main,
      code,
      settings: { "@kazukit/oxlint-typescript": { project: true } },
      type: "string",
    });
  });
}

{
  const dir = project("same-run");
  const main = join(dir, "main.ts");
  const dep = join(dir, "dep.ts");
  const depCode = (type: string) => `export type V = ${type};
declare const w: V;
w;
`;
  const code = `import type { V } from "./dep.ts";
declare const v: V;
v;
`;
  describe("1回の実行で続けて lint するファイルの間で", () => {
    beforeAll(async () => {
      writeFileSync(main, code);
      writeFileSync(dep, depCode("string"));
      await nextLintRun();
    });
    observe({
      name: "依存ファイルの保存前の内容は number",
      filename: dep,
      code: depCode("number"),
      type: "number",
    });
    observe({
      name: "依存元には保存前の内容を使わず string",
      filename: main,
      code,
      type: "string",
    });
    describe("依存ファイルを実行の途中で保存したとき", () => {
      beforeAll(() => writeFileSync(dep, depCode("boolean")));
      observe({
        name: "依存ファイルは保存した内容の boolean",
        filename: dep,
        code: depCode("boolean"),
        type: "boolean",
      });
      observe({
        name: "依存元も保存した内容の boolean",
        filename: main,
        code,
        type: "boolean",
      });
    });
  });
}

// The two scenarios below leave a missing tsconfig in the session when they
// fail, so they come last to keep the other scenarios independent of them.
{
  const dir = project("missing-project");
  const main = join(dir, "main.ts");
  const code = "declare const v: string;\nv;\n";
  writeFileSync(main, code);
  observeInSteps(
    "project に存在しないパスを書くと型情報を返さず、正しいパスに直すと型を返す",
    [
      {
        name: "存在しないパスでは型情報なし",
        save: {},
        filename: main,
        code,
        settings: {
          "@kazukit/oxlint-typescript": {
            project: join(dir, "missing.json"),
          },
        },
        type: "型情報なし",
      },
      {
        name: "正しいパスに直した次の実行では string",
        save: {},
        filename: main,
        code,
        settings: {
          "@kazukit/oxlint-typescript": {
            project: join(dir, "tsconfig.json"),
          },
        },
        type: "string",
      },
    ],
  );
}

{
  const removed = project("removed-tsconfig");
  const other = project("after-removed-tsconfig");
  const removedMain = join(removed, "main.ts");
  const otherMain = join(other, "main.ts");
  const removedCode = "declare const v: string;\nv;\n";
  const otherCode = "declare const v: number;\nv;\n";
  writeFileSync(removedMain, removedCode);
  writeFileSync(otherMain, otherCode);
  describe("開いた tsconfig を消したあとも、別のプロジェクトのファイルは型を返す", () => {
    describe("tsconfig を消す前のプロジェクト", () => {
      beforeAll(nextLintRun);
      observe({
        name: "string",
        filename: removedMain,
        code: removedCode,
        type: "string",
      });
    });
    describe("tsconfig を消した次の実行での別のプロジェクト", () => {
      beforeAll(async () => {
        rmSync(join(removed, "tsconfig.json"));
        await nextLintRun();
      });
      observe({
        name: "number",
        filename: otherMain,
        code: otherCode,
        type: "number",
      });
    });
  });
}
