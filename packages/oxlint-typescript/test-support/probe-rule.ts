import { defineRule } from "@oxlint/plugins";
import type { ESTree, Rule } from "@oxlint/plugins";

import type { TypeServices } from "../services.ts";
import { getTypeServices } from "../session.ts";

export const probeRule = (
  show: (services: TypeServices, node: ESTree.Node) => string,
): Rule =>
  defineRule({
    meta: {
      messages: { probe: "{{value}}" },
      schema: [
        {
          type: "object",
          properties: { selector: { type: "string" } },
          required: ["selector"],
          additionalProperties: false,
        },
      ],
    },
    create(context) {
      const { selector } = context.options[0] as { selector: string };
      return {
        [selector]: (node: ESTree.Node) => {
          const services = getTypeServices(context);
          context.report({
            messageId: "probe",
            data: { value: services ? show(services, node) : "型情報なし" },
            node,
          });
        },
      };
    },
  });
