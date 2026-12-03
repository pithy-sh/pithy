// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { PithyHonoEnv } from "@pithy-sh/core/src/capability/capability";
import { describeRoute } from "@pithy-sh/core/src/http/routeSpec";
import { validate } from "@pithy-sh/core/src/http/validation";
import type { Context, Hono, MiddlewareHandler } from "hono";
import type { QueryCaller } from "../queries/registry";
import type { Schedules } from "../schedules/registry";
import { DeletedSchedule, ScheduleList, ScheduleStatsView, ScheduleView } from "./responses";
import { type AgentClaim, CreateScheduleBody, ScheduleActionBody, ScheduleParams, StatsQuery } from "./schemas";
import { scheduleStatsView, scheduleView } from "./views";

/**
 * The schedule routes, mounted beside the saved-query routes when the lakehouse they read declares `schedules: true`.
 *
 * | Method | Path | Who | What |
 * |---|---|---|---|
 * | POST | `/schedules` | the saved query's power | Create a schedule. The creator owns it. |
 * | GET | `/schedules` | any signed-in person | The organization's schedules the caller may see. |
 * | GET | `/schedules/:id` | the power, or the owner | One schedule. |
 * | POST | `/schedules/:id/pause` | the power, or the owner | Pause it. |
 * | POST | `/schedules/:id/resume` | the power | Resume it. The resumer becomes its owner. |
 * | DELETE | `/schedules/:id` | the power, or the owner | Delete it. |
 * | GET | `/schedules/:id/stats` | the power, or the owner | Its runs, bytes and rows written, from the run log. |
 *
 * The power is the saved query's, read from its record, so each route checks it in the registry. A caller who could
 * neither manage a schedule nor holds its power gets the 404 a missing one gets.
 */
export interface ScheduleRouteWiring {
  readonly base: string;
  readonly requireAuth: () => MiddlewareHandler<PithyHonoEnv>;
  readonly callerOf: (c: Context<PithyHonoEnv>, agent?: AgentClaim) => Promise<QueryCaller>;
  readonly schedulesOf: (c: Context<PithyHonoEnv>) => Schedules;
}

export function registerScheduleRoutes(app: Hono<PithyHonoEnv>, wiring: ScheduleRouteWiring): void {
  const { base, requireAuth, callerOf, schedulesOf } = wiring;
  const verification = ["bearer", "session"] as const;

  app.post(
    `${base}/schedules`,
    describeRoute({
      summary: "Run a saved query on a schedule into a derived table.",
      description:
        "Takes the saved query's power, and the caller becomes the owner each run runs as. The target must be a derived table the lakehouse declares. Caller-bound parameters are bound from the schedule, never from the body.",
      verification: [...verification],
      operation: "schedules.create",
      tool: { effect: "writes" },
      responses: { 201: ScheduleView },
    }),
    requireAuth(),
    validate("json", CreateScheduleBody),
    async (c) => {
      const { agent, ...input } = c.req.valid("json");
      const created = await schedulesOf(c).create(input, await callerOf(c, agent));
      return c.json(scheduleView(created) satisfies ScheduleView, 201);
    },
  );

  app.get(
    `${base}/schedules`,
    describeRoute({
      summary: "List the organization's schedules you may see.",
      verification: [...verification],
      operation: "schedules.list",
      tool: true,
      responses: { 200: ScheduleList },
    }),
    requireAuth(),
    async (c) => {
      const schedules = await schedulesOf(c).list(await callerOf(c));
      return c.json({ schedules: schedules.map(scheduleView) } satisfies ScheduleList);
    },
  );

  app.get(
    `${base}/schedules/:id`,
    describeRoute({
      summary: "Read one schedule.",
      verification: [...verification],
      operation: "schedules.get",
      tool: true,
      responses: { 200: ScheduleView },
    }),
    requireAuth(),
    validate("param", ScheduleParams),
    async (c) => {
      const { id } = c.req.valid("param");
      return c.json(scheduleView(await schedulesOf(c).get(id, await callerOf(c))) satisfies ScheduleView);
    },
  );

  app.post(
    `${base}/schedules/:id/pause`,
    describeRoute({
      summary: "Pause a schedule.",
      description: "Takes the saved query's power, or being the owner. A paused schedule runs nothing until resumed.",
      verification: [...verification],
      operation: "schedules.pause",
      responses: { 200: ScheduleView },
    }),
    requireAuth(),
    validate("param", ScheduleParams),
    validate("json", ScheduleActionBody),
    async (c) => {
      const { id } = c.req.valid("param");
      const { agent } = c.req.valid("json");
      return c.json(scheduleView(await schedulesOf(c).pause(id, await callerOf(c, agent))) satisfies ScheduleView);
    },
  );

  app.post(
    `${base}/schedules/:id/resume`,
    describeRoute({
      summary: "Resume a paused schedule, and own it.",
      description:
        "Takes the saved query's power. The resumer becomes the owner each run runs as. Missed periods run on the next tick, up to seven.",
      verification: [...verification],
      operation: "schedules.resume",
      responses: { 200: ScheduleView },
    }),
    requireAuth(),
    validate("param", ScheduleParams),
    validate("json", ScheduleActionBody),
    async (c) => {
      const { id } = c.req.valid("param");
      const { agent } = c.req.valid("json");
      return c.json(scheduleView(await schedulesOf(c).resume(id, await callerOf(c, agent))) satisfies ScheduleView);
    },
  );

  app.delete(
    `${base}/schedules/:id`,
    describeRoute({
      summary: "Delete a schedule.",
      description: "Takes the saved query's power, or being the owner. Its derived table and its runs stay.",
      verification: [...verification],
      operation: "schedules.delete",
      responses: { 200: DeletedSchedule },
    }),
    requireAuth(),
    validate("param", ScheduleParams),
    async (c) => {
      const { id } = c.req.valid("param");
      await schedulesOf(c).remove(id, await callerOf(c));
      return c.json({ id, deleted: true } satisfies DeletedSchedule);
    },
  );

  app.get(
    `${base}/schedules/:id/stats`,
    describeRoute({
      summary: "Read how often a schedule ran, what it scanned and what it wrote.",
      description: "Read from the run log, one Basin query.",
      verification: [...verification],
      operation: "schedules.stats",
      responses: { 200: ScheduleStatsView },
    }),
    requireAuth(),
    validate("param", ScheduleParams),
    validate("query", StatsQuery),
    async (c) => {
      const { id } = c.req.valid("param");
      const window = c.req.valid("query");
      const stats = await schedulesOf(c).stats(
        id,
        {
          ...(window.from === undefined ? {} : { from: new Date(window.from) }),
          ...(window.to === undefined ? {} : { to: new Date(window.to) }),
        },
        await callerOf(c),
      );
      return c.json(scheduleStatsView(id, stats) satisfies ScheduleStatsView);
    },
  );
}
