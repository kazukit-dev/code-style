import { definePlugin } from "@oxlint/plugins";

import noUnusedReturnTypeMember from "./rules/no-unused-return-type-member.ts";

export default definePlugin({
  meta: {
    name: "@kazukit/type-aware",
  },
  rules: {
    "no-unused-return-type-member": noUnusedReturnTypeMember,
  },
});
