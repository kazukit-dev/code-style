import type { ESTree } from "@oxlint/plugins";
import type { Node, SourceFile } from "typescript/ast";
import type { Checker, Type } from "typescript/sync";

import { createNodeMap } from "./node-map.ts";

export type TypeServices = {
  checker: Checker;
  tsNodeOf: (node: ESTree.Node) => Node | undefined;
  getTypeAtLocation: (node: ESTree.Node) => Type | undefined;
};

export const createTypeServices = (
  checker: Checker,
  sourceFile: SourceFile,
): TypeServices => {
  const tsNodeOf = createNodeMap(sourceFile);
  return {
    checker,
    tsNodeOf,
    getTypeAtLocation: (node) => {
      const tsNode = tsNodeOf(node);
      return tsNode && checker.getTypeAtLocation(tsNode);
    },
  };
};
