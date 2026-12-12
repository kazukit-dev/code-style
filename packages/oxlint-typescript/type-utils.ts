import type { Type } from "typescript/unstable/sync";

export const unionTypeParts = (type: Type): Type[] =>
  type.isUnionType() ? type.getTypes().flatMap(unionTypeParts) : [type];

export const isTypeFlagSet = (type: Type, flags: number): boolean =>
  (type.flags & flags) !== 0;
