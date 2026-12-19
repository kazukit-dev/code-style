import { definePlugin } from "@oxlint/plugins";

import noOuterData from "./rules/no-outer-data.ts";

export default definePlugin({
  meta: {
    name: "@kazukit/testing",
  },
  rules: {
    "no-outer-data": noOuterData,
  },
});
