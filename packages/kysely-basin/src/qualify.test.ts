// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { RawNode, SelectModifierNode, sql } from "kysely";
import { describe, expect, it } from "vitest";
import { isQualifyModifier, qualify } from "./qualify";

const modifierOf = (node: ReturnType<typeof sql.raw>) =>
  SelectModifierNode.createWithExpression(node.toOperationNode());

describe("isQualifyModifier", () => {
  it("recognizes what qualify() leaves", () => {
    expect(isQualifyModifier(modifierOf(qualify(sql`x = 1`)))).toBe(true);
  });

  it("recognizes the same shape written by hand, in any case", () => {
    const node = SelectModifierNode.createWithExpression(RawNode.create(["QUALIFY ", ""], [sql`x`.toOperationNode()]));
    expect(isQualifyModifier(node)).toBe(true);
  });

  it("ignores any other end modifier", () => {
    expect(isQualifyModifier(SelectModifierNode.create("ForUpdate"))).toBe(false);
    expect(isQualifyModifier(modifierOf(sql`for update`))).toBe(false);
    expect(isQualifyModifier(modifierOf(sql`qualify a = ${sql.ref("b")} and c`))).toBe(false);
  });
});
