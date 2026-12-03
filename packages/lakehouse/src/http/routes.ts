// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Table } from "@pithy-sh/basin/src/table/define";
import type { PithyHonoEnv } from "@pithy-sh/core/src/capability/capability";
import { InternalError, UnauthorizedError } from "@pithy-sh/core/src/error/pithyError";
import { describeRoute } from "@pithy-sh/core/src/http/routeSpec";
import { validate } from "@pithy-sh/core/src/http/validation";
import type { Context, Hono, MiddlewareHandler } from "hono";
import type { Kysely } from "kysely";
import type { SavedQueriesConfig } from "../config/config";
import type { QueryPrincipal } from "../data/identity";
import { scheduleStore } from "../data/scheduleStore";
import { savedQueryStore } from "../data/store";
import { type D1Binding, lakehouseDatabase } from "../data/tables";
import { LakehouseNotSyncedError } from "../error/errors";
import type { AnyTables } from "../queries/compile";
import { createSavedQueries, type QueryCaller, type QueryLakehouse, type SavedQueries } from "../queries/registry";
import { createSchedules, type Schedules } from "../schedules/registry";
import {
  AdHocResultView,
  CostEstimateView,
  DeletedQuery,
  QueryResultView,
  QueryStatsView,
  SavedQueryList,
  SavedQueryView,
} from "./responses";
import { registerScheduleRoutes } from "./scheduleRoutes";
import {
  AdHocBody,
  type AgentClaim,
  QueryParams,
  RunQueryBody,
  SaveQueryBody,
  StatsQuery,
  UpdateQueryBody,
} from "./schemas";
import { savedQueryView, statsView } from "./views";

/**
 * The saved-query routes, mounted at `basePath` (default `/lakehouse`).
 *
 * | Method | Path | Who | What |
 * |---|---|---|---|
 * | POST | `/queries` | `authorPower` | Save a query under a new name. |
 * | GET | `/queries` | any signed-in person | The queries the caller may run or author. |
 * | GET | `/queries/:name` | the record's power, or `authorPower` | One saved query. |
 * | PUT | `/queries/:name` | `authorPower` | Change a saved query. |
 * | DELETE | `/queries/:name` | `authorPower` | Delete a saved query. |
 * | POST | `/queries/:name/run` | the record's power | Run it, arguments in the body. |
 * | GET | `/queries/:name/stats` | the record's power, or `authorPower` | Its runs and bytes, from the run log. |
 * | POST | `/adhoc/estimate` | `authorPower` | Estimate an unsaved query from its plan. |
 * | POST | `/adhoc/run` | `authorPower` | Run an unsaved query under the cap. |
 *
 * A record's power is read from the record, so the run and read routes check it in the handler. A caller who could
 * neither run nor author a query gets the 404 a missing one gets. With `schedules`, the schedule routes in
 * `./scheduleRoutes` mount beside these.
 */

export interface SavedQueryRoutesOptions {
  readonly config: SavedQueriesConfig;
  /** The tables of the lakehouse queries read. */
  readonly tables: readonly Table[];
  /** Every power the role catalog declares, read after composition. */
  readonly declaredPowers: () => readonly string[];
  /** Mount the schedule routes too: the lakehouse declares `schedules: true`. */
  readonly schedules?: boolean;
}

function requireAuth(): MiddlewareHandler<PithyHonoEnv> {
  return async (c, next) => {
    if (!c.var.auth) {
      throw new UnauthorizedError({
        message: "Authentication required.",
        action: "Sign in and retry with a valid session or bearer token.",
      });
    }
    await next();
  };
}

export function registerSavedQueryRoutes(options: SavedQueryRoutesOptions): (app: Hono<PithyHonoEnv>) => void {
  const { config } = options;
  const base = config.basePath;
  const verification = ["bearer", "session"] as const;

  /** The caller as the registry sees it: the person, or the agent they say acts for them. */
  async function callerOf(c: Context<PithyHonoEnv>, agent?: AgentClaim): Promise<QueryCaller> {
    const userId = c.var.auth?.userId;
    if (userId === undefined) throw new UnauthorizedError({ message: "Authentication required." });
    const acting = await c.var.actingOrganization();
    const principal: QueryPrincipal =
      agent === undefined
        ? { kind: "person", id: userId, onBehalfOf: null }
        : { kind: "agent", id: agent.id, onBehalfOf: userId };
    return {
      principal,
      organizationId: acting?.organizationId ?? null,
      roleAllows: (power) => acting?.roleAllows(power) ?? false,
    };
  }

  function databaseOf(c: Context<PithyHonoEnv>) {
    const d1 = c.env.DB as D1Binding | undefined;
    if (!d1) throw new InternalError({ detail: "The saved-query routes require a `DB` D1 binding." });
    return lakehouseDatabase(d1);
  }

  function lakehouseOf(c: Context<PithyHonoEnv>): QueryLakehouse {
    const surface = (c.var.lakehouse as Record<string, unknown> | undefined)?.[config.lakehouse];
    if (surface === undefined) {
      throw new LakehouseNotSyncedError({ detail: `no lakehouse named ${config.lakehouse} is composed` });
    }
    return surface as QueryLakehouse;
  }

  function schedulesOf(c: Context<PithyHonoEnv>): Schedules {
    const db = databaseOf(c);
    return createSchedules({
      schedules: scheduleStore(db),
      queries: savedQueryStore(db),
      tables: options.tables,
      authorPower: config.authorPower,
      emit: c.var.emit,
      db: () => lakehouseOf(c).db as Kysely<AnyTables>,
    });
  }

  function registryOf(c: Context<PithyHonoEnv>): SavedQueries {
    const log = c.var.log;
    return createSavedQueries({
      store: savedQueryStore(databaseOf(c)),
      lakehouse: () => lakehouseOf(c),
      tables: options.tables,
      declaredPowers: options.declaredPowers(),
      authorPower: config.authorPower,
      maxAdHocBytes: config.maxAdHocBytes,
      emit: c.var.emit,
      onRunLogFailure: (error) =>
        log.error("lakehouse run log write failed", { error: error instanceof Error ? error.message : String(error) }),
    });
  }

  return (app) => {
    app.post(
      `${base}/queries`,
      describeRoute({
        summary: "Save a query under a name.",
        description:
          "The required power must be one the role catalog declares. The query is held to the lakehouse and to the guard before it is saved, and is callable at once.",
        verification: [...verification],
        power: config.authorPower,
        operation: "queries.save",
        tool: { effect: "writes" },
        responses: { 201: SavedQueryView },
      }),
      requireAuth(),
      validate("json", SaveQueryBody),
      async (c) => {
        const { agent, ...input } = c.req.valid("json");
        const saved = await registryOf(c).save(input, await callerOf(c, agent));
        return c.json(savedQueryView(saved) satisfies SavedQueryView, 201);
      },
    );

    app.get(
      `${base}/queries`,
      describeRoute({
        summary: "List the saved queries you may run or author.",
        verification: [...verification],
        operation: "queries.list",
        tool: true,
        responses: { 200: SavedQueryList },
      }),
      requireAuth(),
      async (c) => {
        const records = await registryOf(c).list(await callerOf(c));
        return c.json({ queries: records.map(savedQueryView) } satisfies SavedQueryList);
      },
    );

    app.get(
      `${base}/queries/:name`,
      describeRoute({
        summary: "Read one saved query.",
        verification: [...verification],
        operation: "queries.get",
        tool: true,
        responses: { 200: SavedQueryView },
      }),
      requireAuth(),
      validate("param", QueryParams),
      async (c) => {
        const { name } = c.req.valid("param");
        return c.json(savedQueryView(await registryOf(c).get(name, await callerOf(c))) satisfies SavedQueryView);
      },
    );

    app.put(
      `${base}/queries/:name`,
      describeRoute({
        summary: "Change a saved query.",
        description: "Its name and creator stay. The new power and query are checked as a save checks them.",
        verification: [...verification],
        power: config.authorPower,
        operation: "queries.update",
        responses: { 200: SavedQueryView },
      }),
      requireAuth(),
      validate("param", QueryParams),
      validate("json", UpdateQueryBody),
      async (c) => {
        const { name } = c.req.valid("param");
        const { agent, ...fields } = c.req.valid("json");
        const changed = await registryOf(c).update({ name, ...fields }, await callerOf(c, agent));
        return c.json(savedQueryView(changed) satisfies SavedQueryView);
      },
    );

    app.delete(
      `${base}/queries/:name`,
      describeRoute({
        summary: "Delete a saved query.",
        verification: [...verification],
        power: config.authorPower,
        operation: "queries.delete",
        responses: { 200: DeletedQuery },
      }),
      requireAuth(),
      validate("param", QueryParams),
      async (c) => {
        const { name } = c.req.valid("param");
        await registryOf(c).remove(name, await callerOf(c));
        return c.json({ name, deleted: true } satisfies DeletedQuery);
      },
    );

    app.post(
      `${base}/queries/:name/run`,
      describeRoute({
        summary: "Run a saved query by name.",
        description:
          "Takes the record's power. Arguments travel in the body and are validated against the declared parameters; a caller-bound one is filled from the caller, and a body that sets it is refused. Each run appends one row to the run log.",
        verification: [...verification],
        operation: "queries.run",
        tool: { effect: "writes" },
        responses: { 200: QueryResultView },
      }),
      requireAuth(),
      validate("param", QueryParams),
      validate("json", RunQueryBody),
      async (c) => {
        const { name } = c.req.valid("param");
        const body = c.req.valid("json");
        const result = await registryOf(c).run(name, body.arguments, await callerOf(c, body.agent));
        return c.json(result satisfies QueryResultView);
      },
    );

    app.get(
      `${base}/queries/:name/stats`,
      describeRoute({
        summary: "Read how often a saved query ran and what it scanned.",
        description: "Read from the run log, one Basin query. Nothing about a run is kept in D1.",
        verification: [...verification],
        operation: "queries.stats",
        responses: { 200: QueryStatsView },
      }),
      requireAuth(),
      validate("param", QueryParams),
      validate("query", StatsQuery),
      async (c) => {
        const { name } = c.req.valid("param");
        const window = c.req.valid("query");
        const stats = await registryOf(c).stats(
          name,
          {
            ...(window.from === undefined ? {} : { from: new Date(window.from) }),
            ...(window.to === undefined ? {} : { to: new Date(window.to) }),
          },
          await callerOf(c),
        );
        return c.json(statsView(name, stats) satisfies QueryStatsView);
      },
    );

    app.post(
      `${base}/adhoc/estimate`,
      describeRoute({
        summary: "Estimate what an unsaved query would scan.",
        description: "Reads EXPLAIN FORMAT JSON, which scans nothing.",
        verification: [...verification],
        power: config.authorPower,
        operation: "adhoc.estimate",
        responses: { 200: CostEstimateView },
      }),
      requireAuth(),
      validate("json", AdHocBody),
      async (c) => {
        const body = c.req.valid("json");
        const estimate = await registryOf(c).estimate(
          { query: body.query, parameters: body.parameters },
          body.arguments,
          await callerOf(c, body.agent),
        );
        return c.json({ ...estimate, cap: config.maxAdHocBytes } satisfies CostEstimateView);
      },
    );

    app.post(
      `${base}/adhoc/run`,
      describeRoute({
        summary: "Run an unsaved query under the ad-hoc cap.",
        description:
          "Estimated from EXPLAIN FORMAT JSON first, and refused above the cap with nothing run. Audited with its statement. Save what worked to make it a named query.",
        verification: [...verification],
        power: config.authorPower,
        operation: "adhoc.run",
        tool: { effect: "writes" },
        responses: { 200: AdHocResultView },
      }),
      requireAuth(),
      validate("json", AdHocBody),
      async (c) => {
        const body = c.req.valid("json");
        const result = await registryOf(c).runAdHoc(
          { query: body.query, parameters: body.parameters },
          body.arguments,
          await callerOf(c, body.agent),
        );
        return c.json({
          ...result,
          estimate: { ...result.estimate, cap: config.maxAdHocBytes },
        } satisfies AdHocResultView);
      },
    );

    if (options.schedules === true) registerScheduleRoutes(app, { base, requireAuth, callerOf, schedulesOf });
  };
}
