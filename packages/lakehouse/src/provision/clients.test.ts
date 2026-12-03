// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { fakeAccount } from "@pithy-sh/basin/src/testing/fakeAccount";
import { ACCOUNT, BUCKET } from "@pithy-sh/basin/src/testing/probe";
import { describe, expect, test } from "vitest";
import { basinClients } from "./clients";

describe("basinClients", () => {
  test("reaches Basin with the operator's credential, through the injected fetch", async () => {
    const account = fakeAccount();
    const clients = basinClients({ accountId: ACCOUNT, token: "operator", fetch: account.fetch });
    expect(await clients.pipelines.listStreams()).toEqual([]);
    expect((await clients.catalog(BUCKET).get()).status).toBe("active");
    expect(await clients.cutover(BUCKET).landed("telemetry", "spans__00000000", "m-1")).toBe(false);
    expect(account.requests.map((request) => request.headers.authorization)).toEqual([
      "Bearer operator",
      "Bearer operator",
      "Bearer operator",
    ]);
  });
});
