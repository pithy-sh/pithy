// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { pageViews, pageViewsDaily } from "@pithy-sh/basin/src/testing/exampleTables";
import type { PithyHonoEnv } from "@pithy-sh/core/src/capability/capability";
import { pathParams, uncoveredParamRoutes } from "@pithy-sh/core/src/http/routeContract";
import { appTools } from "@pithy-sh/core/src/mcp/tools";
import {
  addressedParameters,
  openApiDocument,
  undescribedFields,
  undescribedRoutes,
} from "@pithy-sh/core/src/openapi/document";
import { Hono } from "hono";
import { describe, expect, test } from "vitest";
import { SavedQueriesConfig } from "../config/config";
import { queryRuns } from "../queries/runLog";
import { registerSavedQueryRoutes } from "./routes";
import { savedQueryRouteTable } from "./routeTable";

/**
 * The route request contract, applied to this package: every `:segment` validated, every route described, every
 * field described, and no argument in a URL. A composed app is only inspected; nothing is bound and no request is made.
 */
function composed(): Hono<PithyHonoEnv> {
  const app = new Hono<PithyHonoEnv>();
  registerSavedQueryRoutes({
    config: SavedQueriesConfig.parse({ lakehouse: "analytics", authorPower: "analytics:author" }),
    tables: [pageViews, pageViewsDaily, queryRuns],
    declaredPowers: () => ["analytics:author"],
    schedules: true,
  })(app);
  return app;
}

describe("saved-query route contract", () => {
  test("every param-bearing route validates its params", async () => {
    expect(await uncoveredParamRoutes(composed() as unknown as Hono<never>)).toEqual([]);
  });

  test("the gate is not vacuous: it sees every param route", () => {
    const paths = [
      ...new Set(
        composed()
          .routes.filter((route) => pathParams(route.path).length > 0)
          .map((route) => route.path),
      ),
    ].sort();
    expect(paths).toEqual([
      "/lakehouse/queries/:name",
      "/lakehouse/queries/:name/run",
      "/lakehouse/queries/:name/stats",
      "/lakehouse/schedules/:id",
      "/lakehouse/schedules/:id/pause",
      "/lakehouse/schedules/:id/resume",
      "/lakehouse/schedules/:id/stats",
    ]);
  });

  test("the declared table is exactly what mounts", () => {
    const mounted = composed().routes.map((route) => `${route.method} ${route.path}`);
    const declared = savedQueryRouteTable("/lakehouse", { schedules: true }).map(
      (route) => `${route.method} ${route.path}`,
    );
    expect([...new Set(mounted)].sort()).toEqual(declared.sort());
  });
});

describe("route contract: every route is described for the OpenAPI contract", () => {
  const groups = () => [{ tag: "lakehouse", routes: composed().routes }];

  test("every route declares describeRoute", () => {
    expect(undescribedRoutes(groups())).toEqual([]);
  });

  test("every field and parameter in the contract carries a description", () => {
    const document = openApiDocument({ title: "lakehouse", version: "0" }, groups());
    expect(Object.keys(document.paths).length).toBeGreaterThan(0);
    expect(undescribedFields(document)).toEqual([]);
  });

  test("no argument or free text travels in a URL: a run's arguments are a POST body", () => {
    const document = openApiDocument({ title: "lakehouse", version: "0" }, groups());
    expect(addressedParameters(document)).toEqual([]);
    const run = (document.paths["/lakehouse/queries/{name}/run"] as Record<string, { requestBody?: unknown }>).post;
    expect(run?.requestBody).toBeDefined();
    const create = (document.paths["/lakehouse/schedules"] as Record<string, { requestBody?: unknown }>).post;
    expect(create?.requestBody).toBeDefined();
  });

  test("without schedules, no schedule route mounts", () => {
    const app = new Hono<PithyHonoEnv>();
    registerSavedQueryRoutes({
      config: SavedQueriesConfig.parse({ lakehouse: "analytics", authorPower: "analytics:author" }),
      tables: [pageViews, queryRuns],
      declaredPowers: () => ["analytics:author"],
    })(app);
    expect(app.routes.some((route) => route.path.includes("/schedules"))).toBe(false);
    expect(savedQueryRouteTable("/lakehouse").some((route) => route.path.includes("/schedules"))).toBe(false);
  });
});

describe("agent tools: none can create or name a system job", () => {
  test("every tool's input names no system job, and every body a tool sends, and the query in it, refuses a key it does not declare", () => {
    const tools = appTools([{ tag: "lakehouse", routes: composed().routes }]);
    expect(tools.map((tool) => tool.operation)).toEqual(
      expect.arrayContaining(["schedules.create", "schedules.get", "schedules.list", "queries.save"]),
    );
    for (const tool of tools) {
      expect(JSON.stringify(tool.inputSchema), tool.name).not.toMatch(/systemJob/i);
      const body = (tool.inputSchema as { properties?: { body?: Record<string, unknown> } }).properties?.body;
      if (body === undefined) continue;
      expect(body.additionalProperties, tool.name).toBe(false);
      const query = (body.properties as Record<string, Record<string, unknown>> | undefined)?.query;
      if (query?.properties !== undefined) expect(query.additionalProperties, `${tool.name} query`).toBe(false);
    }
  });
});
