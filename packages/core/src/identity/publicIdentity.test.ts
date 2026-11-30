// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, test } from "vitest";
import { defineCapability, type PithyMiddleware } from "../capability/capability";
import { createBackend } from "../createBackend";
import { routesOf } from "../http/lazyRoutes";
import { noPublicIdentity, type PublicIdentity } from "./publicIdentity";

/** An app with one route that answers what `c.var.publicIdentity` resolves the ids in its query to. */
function probe() {
  return defineCapability({
    name: "app",
    requiredBindings: [],
    routes: routesOf((a) => {
      a.get("/identity", async (c) => {
        const identity = c.var.publicIdentity;
        const handles = await identity.handlesOf(["u1", "u2"]);
        return c.json({ handles: identity.handles, resolved: Object.fromEntries(handles) });
      });
    }),
  });
}

describe("noPublicIdentity", () => {
  test("has no handles and resolves nobody", async () => {
    expect(noPublicIdentity.handles).toBe(false);
    expect([...(await noPublicIdentity.handlesOf(["u1"]))]).toEqual([]);
  });
});

describe("c.var.publicIdentity", () => {
  test("is the empty identity when no capability fills it", async () => {
    const res = await createBackend({ capabilities: [], app: probe() }).request("/identity", {}, {});
    expect(await res.json()).toEqual({ handles: false, resolved: {} });
  });

  test("is what a capability's middleware publishes", async () => {
    const asked: (readonly string[])[] = [];
    const filled: PublicIdentity = {
      handles: true,
      handlesOf: async (userIds) => {
        asked.push(userIds);
        return new Map([["u1", "ada"]]);
      },
    };
    const publish: PithyMiddleware = (app) => {
      app.use("*", async (c, next) => {
        c.set("publicIdentity", filled);
        await next();
      });
    };
    const identity = defineCapability({ name: "identity", requiredBindings: [], middleware: [publish] });
    const res = await createBackend({ capabilities: [identity], app: probe() }).request("/identity", {}, {});
    expect(await res.json()).toEqual({ handles: true, resolved: { u1: "ada" } });
    expect(asked).toEqual([["u1", "u2"]]);
  });
});
