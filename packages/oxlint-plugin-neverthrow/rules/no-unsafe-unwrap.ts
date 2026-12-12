import { defineRule } from "@oxlint/plugins";
import type { ESTree } from "@oxlint/plugins";

const UNSAFE_UNWRAP_METHODS = new Set(["_unsafeUnwrap", "_unsafeUnwrapErr"]);

const getStaticPropertyName = (
  node: ESTree.MemberExpression,
): string | null => {
  const property = node.property;
  if (!node.computed) {
    return property.type === "Identifier" ? property.name : null;
  }
  return property.type === "Literal" && typeof property.value === "string"
    ? property.value
    : null;
};

export default defineRule({
  meta: {
    docs: {
      description:
        "Disallow neverthrow's `_unsafeUnwrap` and `_unsafeUnwrapErr`, which throw instead of surfacing the error path",
    },
    messages: {
      unsafeUnwrap:
        "`{{method}}` throws when the Result holds the other variant. Handle both variants with `match`, `unwrapOr`, `andThen`, or an `isOk`/`isErr` check.",
    },
  },
  create(context) {
    return {
      MemberExpression(node) {
        const name = getStaticPropertyName(node);
        if (name === null || !UNSAFE_UNWRAP_METHODS.has(name)) return;

        context.report({
          messageId: "unsafeUnwrap",
          data: { method: name },
          node: node.property,
        });
      },
    };
  },
});
