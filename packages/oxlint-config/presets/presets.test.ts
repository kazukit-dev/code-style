import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, test } from "vitest";

const nodeModules = fileURLToPath(new URL("../node_modules", import.meta.url));
const indexUrl = new URL("../index.ts", import.meta.url).href;

const projects: string[] = [];

afterEach(() => {
  for (const project of projects.splice(0)) {
    rmSync(project, { recursive: true, force: true });
  }
});

function lint(config: string, files: Record<string, string>) {
  const project = mkdtempSync(join(tmpdir(), "oxlint-config-"));
  projects.push(project);
  const sources = {
    "package.json": `{ "type": "module" }`,
    "oxlint.config.ts": `import { base, bun, node, vitest } from "${indexUrl}";\nexport default ${config};`,
    ...files,
  };
  for (const [path, source] of Object.entries(sources)) {
    writeFileSync(join(project, path), source);
  }
  symlinkSync(nodeModules, join(project, "node_modules"));
  const { status, stdout } = spawnSync(
    join(nodeModules, ".bin/oxlint"),
    ["-c", "oxlint.config.ts", "--format", "unix", ...Object.keys(files)],
    { cwd: project, encoding: "utf8" },
  );
  return { status, stdout };
}

describe("base", () => {
  test("correctness の違反があると lint が失敗する", () => {
    const result = lint("{ extends: [base] }", {
      "a.ts": "export const isNaN = (x: number) => x === NaN;",
    });

    expect(result.stdout).toContain("Error/eslint(use-isnan)");
    expect(result.status).toBe(1);
  });

  test("利用者が設定を足さなくても、型情報を使うルールが動く", () => {
    const result = lint("{ extends: [base] }", {
      "a.ts":
        "async function save() { return 1; }\nexport function run() { save(); }",
    });

    expect(result.stdout).toContain("Error/typescript(no-floating-promises)");
    expect(result.status).toBe(1);
  });

  test("1つの == null を1件だけ報告する", () => {
    const result = lint("{ extends: [base] }", {
      "a.ts": "export const isNil = (x: unknown) => x == null;",
    });

    expect(result.stdout).toContain("\n1 problem\n");
  });

  test("props を1つ継承するだけの interface は報告しない", () => {
    const result = lint("{ extends: [base] }", {
      "a.ts":
        "interface Props { a: string }\nexport interface ButtonProps extends Props {}",
    });

    expect(result).toEqual({ status: 0, stdout: "" });
  });
});

describe("node", () => {
  test("extends した設定で Node.js のグローバル変数を定義済みとして扱う", () => {
    const result = lint(
      `{ extends: [base, node], rules: { "no-undef": "error" } }`,
      { "a.ts": "export const cwd = process.cwd();" },
    );

    expect(result).toEqual({ status: 0, stdout: "" });
  });
});

describe("bun", () => {
  test("extends した設定で Bun を定義済みとして扱う", () => {
    const result = lint(
      `{ extends: [base, bun], rules: { "no-undef": "error" } }`,
      { "a.ts": `export const file = Bun.file("a.txt");` },
    );

    expect(result).toEqual({ status: 0, stdout: "" });
  });

  test("node:fs/promises のようなサブパスの import も禁止する", () => {
    const result = lint("{ extends: [base, bun] }", {
      "a.ts": `export { readFile } from "node:fs/promises";`,
    });

    expect(result.stdout).toContain("eslint(no-restricted-imports)");
    expect(result.status).toBe(1);
  });
});

describe("vitest", () => {
  test("skip したテストは警告にとどめ、lint を失敗させない", () => {
    const result = lint("{ extends: [base, vitest] }", {
      "a.test.ts": `import { expect, test } from "vitest";\ntest.skip("a", () => { expect(1).toBe(1); });`,
    });

    expect(result.stdout).toContain("Warning/vitest(no-disabled-tests)");
    expect(result.status).toBe(0);
  });

  test("真偽値の検証に toBeTruthy を使うと報告し、toBe(true) は報告しない", () => {
    const result = lint("{ extends: [base, vitest] }", {
      "a.test.ts": `import { expect, test } from "vitest";\ntest("a", () => { expect(Number("1")).toBeTruthy(); });\ntest("b", () => { expect(Boolean("1")).toBe(true); });`,
    });

    expect(result.stdout).toContain(
      "Error/vitest(prefer-strict-boolean-matchers)",
    );
    expect(result.stdout).toContain("\n1 problem\n");
  });

  test("同じ describe の中で重複したテスト名を報告する", () => {
    const result = lint("{ extends: [base, vitest] }", {
      "a.test.ts": `import { expect, test } from "vitest";\ntest("a", () => { expect(1).toBe(1); });\ntest("a", () => { expect(2).toBe(2); });`,
    });

    expect(result.stdout).toContain("Error/vitest(no-identical-title)");
    expect(result.status).toBe(1);
  });
});
