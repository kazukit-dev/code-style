import { defineConfig } from "oxlint";

export default defineConfig({
  // Not at the top level: oxlint does not inherit env and globals through `extends`.
  overrides: [
    {
      files: ["**/*"],
      env: {
        node: true,
        es2024: true,
      },
      globals: {
        Bun: "readonly",
      },
    },
  ],
  rules: {
    "eslint/no-restricted-imports": [
      "error",
      {
        patterns: [
          {
            group: ["node:*", "node:*/**"],
            message:
              "Prefer Bun native APIs (e.g. Bun.file, Bun.$) over node: built-ins.",
          },
        ],
      },
    ],
  },
});
