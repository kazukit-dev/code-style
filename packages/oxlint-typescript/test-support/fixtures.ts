/// <reference types="node" />
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll } from "vitest";

// `diskCode` simulates an editor buffer that differs from the saved file.
type Case = {
  name: string;
  code: string;
  diskCode?: string;
  ext?: "ts" | "tsx";
};

// Types are read from files on disk, so each case is written to its own
// directory with a tsconfig, and linted under that absolute filename.
export const onDisk = <T extends Case>(
  cases: T[],
): (Omit<T, "diskCode" | "ext"> & { filename: string })[] => {
  const root = mkdtempSync(join(tmpdir(), "oxlint-typescript-"));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  return cases.map((testCase, index) => {
    const ext = testCase.ext ?? "ts";
    const dir = join(root, String(index));
    mkdirSync(dir);
    writeFileSync(
      join(dir, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          strict: true,
          target: "es2022",
          module: "esnext",
          ...(ext === "tsx" ? { jsx: "preserve" } : {}),
        },
        include: ext === "tsx" ? ["*.ts", "*.tsx"] : ["*.ts"],
      }),
    );
    const filename = join(dir, `case.${ext}`);
    writeFileSync(filename, testCase.diskCode ?? testCase.code);
    const { diskCode: _, ext: __, ...rest } = testCase;
    return { ...rest, filename };
  });
};
