// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { EXIT_CLASS_BY_CODE } from "../terminal/exitClass";
import { assertDeleteConfirmed } from "./confirm";

async function codeOf(work: () => Promise<unknown>): Promise<string> {
  try {
    await work();
  } catch (error) {
    return error instanceof PithyError ? error.payload.code : "not a PithyError";
  }
  return "confirmed";
}

const what = "every row of tenant acme from analytics.pageViews in staging";

describe("assertDeleteConfirmed", () => {
  test("--confirm-delete confirms, and nobody is asked", async () => {
    let asked = false;
    const prompt = async () => {
      asked = true;
      return false;
    };
    expect(await codeOf(() => assertDeleteConfirmed({ what, confirmDelete: true, json: false, prompt }))).toBe(
      "confirmed",
    );
    expect(asked).toBe(false);
  });

  test("a person's yes confirms, and a no refuses as a person's step", async () => {
    expect(
      await codeOf(() => assertDeleteConfirmed({ what, confirmDelete: false, json: false, prompt: async () => true })),
    ).toBe("confirmed");
    expect(
      await codeOf(() => assertDeleteConfirmed({ what, confirmDelete: false, json: false, prompt: async () => false })),
    ).toBe("core/person_required");
  });

  test("under --json, or with nobody to ask, the flag is required and the refusal exits 5", async () => {
    expect(
      await codeOf(() => assertDeleteConfirmed({ what, confirmDelete: false, json: true, prompt: async () => true })),
    ).toBe("core/person_required");
    const refused = await assertDeleteConfirmed({ what, confirmDelete: false, json: false }).catch((error) => error);
    expect((refused as PithyError).payload).toMatchObject({
      code: "core/person_required",
      message: `This deletes ${what}, and a delete cannot be undone.`,
      action: "Run it with --dry-run to see what it removes, then pass --confirm-delete.",
    });
    expect(EXIT_CLASS_BY_CODE["core/person_required"]).toBe("person");
  });
});
