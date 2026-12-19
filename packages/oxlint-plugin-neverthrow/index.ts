import { definePlugin } from "@oxlint/plugins";

import noUnsafeUnwrap from "./rules/no-unsafe-unwrap.ts";

export default definePlugin({
  meta: {
    name: "@kazukit/neverthrow",
  },
  rules: {
    "no-unsafe-unwrap": noUnsafeUnwrap,
  },
});
