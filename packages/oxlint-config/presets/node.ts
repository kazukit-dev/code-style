import { defineConfig } from "oxlint";

export default defineConfig({
  // Not at the top level: oxlint does not inherit env and globals through `extends`.
  overrides: [
    {
      files: ["**/*"],
      env: {
        node: true,
      },
    },
  ],
  rules: {
    "unicorn/prefer-node-protocol": "error",
  },
});
