// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { dateTrunc } from "kysely-basin/src/portability";
import { z } from "zod";
import { defineMaterialization } from "../materialize/materialize";
import type { StreamField } from "../pipelines/client";
import { defineTable, HOUR, MINUTE } from "../table/define";
import type { TableVersion, VersionManifest } from "../versions/manifest";

/** Example A: multi-tenant page views, guarded on tenant and time. */
export const PageView = z
  .object({
    tenantId: z.string().describe("The site the view belongs to."),
    sessionId: z.string().describe("The visit."),
    page: z.string().describe("The path viewed."),
    pageType: z.string().describe("The kind of page."),
    referrerHost: z.string().nullable().describe("The referring host, or null for a direct visit."),
    utmSource: z.string().nullable().describe("utm_source, when the link carried one."),
    occurredAt: z.date().describe("When the page was viewed."),
  })
  .describe("One page view.");

export const pageViews = defineTable({
  name: "pageViews",
  namespace: "analytics",
  schema: PageView,
  timeField: "occurredAt",
  tenantField: "tenantId",
});

const common = {
  tenantId: z.string().describe("The site."),
  sessionId: z.string().describe("The visit."),
  occurredAt: z.date().describe("When it happened."),
};

/** Example B: one union table of interaction events, three variants. */
export const Interaction = z.discriminatedUnion("eventType", [
  z.object({
    ...common,
    eventType: z.literal("pageView").describe("A page view."),
    page: z.string().describe("The path."),
    pageType: z.string().describe("The kind of page."),
  }),
  z.object({
    ...common,
    eventType: z.literal("click").describe("A click."),
    element: z.string().describe("The element clicked."),
    page: z.string().describe("The path."),
  }),
  z.object({
    ...common,
    eventType: z.literal("fileDownload").describe("A download."),
    file: z.string().describe("The file."),
    bytes: z.int().describe("Its size."),
  }),
]);

export const interactions = defineTable({
  name: "interactions",
  namespace: "analytics",
  schema: Interaction,
  timeField: "occurredAt",
  tenantField: "tenantId",
  maxLateness: 6 * HOUR,
  clockSkew: MINUTE,
});

/** Example F: a table whose second version added `mode`. */
export const GameEvent = z
  .object({
    playerId: z.string().describe("The player."),
    score: z.int().nullable().describe("The score, when the event has one."),
    mode: z.string().nullable().describe("The game mode. Added in the second version."),
    occurredAt: z.date().describe("When it happened."),
  })
  .describe("One game event.");

export const gameEvents = defineTable({
  name: "gameEvents",
  namespace: "analytics",
  schema: GameEvent,
  timeField: "occurredAt",
});

/** Example C: a session aggregate, written when the visit closes and again when a late event re-closes it. */
export const Session = z
  .object({
    tenantId: z.string().describe("The site."),
    sessionId: z.string().describe("The visit."),
    startedAt: z.date().describe("When the visit began. The same on every copy."),
    closedAt: z.date().describe("When this copy was written. The newest wins."),
    pageViews: z.int().describe("Pages viewed in the visit."),
    exitPage: z.string().nullable().describe("The last page viewed. Added in the second version."),
  })
  .describe("One visit's aggregate.");

export const sessions = defineTable({
  name: "sessions",
  namespace: "analytics",
  schema: Session,
  timeField: "startedAt",
  tenantField: "tenantId",
  maxLateness: 2 * HOUR,
  latestWins: { key: ["tenantId", "sessionId"], orderBy: "closedAt", fixedPerKey: "startedAt" },
});

/** Example E: conversions, each carrying the client's event id, so a retried insert counts once. */
export const Conversion = z
  .object({
    eventId: z.string().describe("The client's id for the event, the same on every retry."),
    tenantId: z.string().describe("The site."),
    sessionId: z.string().describe("The visit."),
    goal: z.string().describe("The goal reached."),
    revenue: z.number().nullable().describe("What it was worth, when it had a value. Added in the second version."),
    occurredAt: z.date().describe("When it happened."),
  })
  .describe("One conversion.");

export const conversions = defineTable({
  name: "conversions",
  namespace: "analytics",
  schema: Conversion,
  timeField: "occurredAt",
  tenantField: "tenantId",
  dedupe: { key: "eventId", fixedPerKey: "occurredAt" },
});

/** The rollup `materialize()` builds from {@link pageViews}: one row per tenant, page and day. */
export const PageViewsDaily = z
  .object({
    tenantId: z.string().describe("The site."),
    page: z.string().describe("The path viewed."),
    day: z.date().describe("The UTC day the views fell on, at midnight."),
    views: z.int().describe("Views of the page that day."),
    sessions: z.int().describe("Distinct visits that viewed the page that day."),
  })
  .describe("One page's views on one day.");

export const pageViewsDaily = defineTable({
  name: "pageViewsDaily",
  namespace: "analytics",
  schema: PageViewsDaily,
  timeField: "day",
  tenantField: "tenantId",
  derived: true,
});

/** One tenant's daily per-page rollup of {@link pageViews} into {@link pageViewsDaily}, for one window. */
export const dailyPageRollup = defineMaterialization({
  name: "dailyPageRollup",
  tables: [pageViews],
  params: z
    .object({
      tenantId: z.string().min(1).describe("The site to roll up."),
      from: z.date().describe("The first day, at midnight UTC."),
      to: z.date().describe("The day after the last, at midnight UTC."),
    })
    .describe("One tenant's window of days."),
  window: ({ tenantId, from, to }) => ({ from, to, tenant: tenantId }),
  query: (db, { tenantId, from, to }) =>
    db
      .selectFrom("pageViews")
      .select((eb) => [
        "tenantId",
        "page",
        dateTrunc("day", eb.ref("occurredAt")).as("day"),
        eb.fn.countAll<number>().as("views"),
        eb.fn.count<number>("sessionId").distinct().as("sessions"),
      ])
      .where("tenantId", "=", tenantId)
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .groupBy((eb) => ["tenantId", "page", dateTrunc("day", eb.ref("occurredAt"))]),
});

/** A manifest version for tests, with a stand-in hash. */
export function version(tableName: string, fields: readonly StreamField[], live = true): TableVersion {
  return {
    schemaHash: tableName.slice(-8).padEnd(64, "0"),
    tableName,
    fields: [...fields],
    streamName: live ? `${tableName}_stream` : null,
    streamId: live ? `${tableName}-stream-id` : null,
    endpoint: live ? `https://${tableName}-stream-id.ingest.cloudflare.com` : null,
    sinkId: live ? `${tableName}-sink-id` : null,
    pipelineId: live ? `${tableName}-pipeline-id` : null,
    createdAt: "2026-12-01T00:00:00.000Z",
  };
}

/** A manifest: page views and interactions at one version, game events, sessions and conversions at two. */
export const manifest: VersionManifest = {
  format: 1,
  tables: {
    pageViews: { namespace: "analytics", versions: [version("page_views__11111111", pageViews.fields)] },
    pageViewsDaily: {
      namespace: "analytics",
      versions: [version("page_views_daily__dddd0001", pageViewsDaily.fields, false)],
    },
    interactions: { namespace: "analytics", versions: [version("interactions__22222222", interactions.fields)] },
    gameEvents: {
      namespace: "analytics",
      versions: [
        version(
          "game_events__a3f1aaaa",
          gameEvents.fields.filter((field) => field.name !== "mode"),
          false,
        ),
        version("game_events__9c2d9999", gameEvents.fields),
      ],
    },
    sessions: {
      namespace: "analytics",
      versions: [
        version(
          "sessions__5e550001",
          sessions.fields.filter((field) => field.name !== "exit_page"),
          false,
        ),
        version("sessions__5e550002", sessions.fields),
      ],
    },
    conversions: {
      namespace: "analytics",
      versions: [
        version(
          "conversions__c0de0001",
          conversions.fields.filter((field) => field.name !== "revenue"),
          false,
        ),
        version("conversions__c0de0002", conversions.fields),
      ],
    },
  },
};

/** Example D: visits, multi-tenant, carrying the pseudonymous visitor an erasure names. */
export const Visit = z
  .object({
    tenantId: z.string().describe("The site."),
    visitorId: z.string().describe("The visitor, pseudonymous."),
    page: z.string().describe("The path."),
    occurredAt: z.date().describe("When."),
  })
  .describe("One visit.");

/** The first version of {@link visits}, before `referrer`. */
export const visitsV1 = defineTable({
  name: "visits",
  namespace: "analytics",
  schema: Visit,
  timeField: "occurredAt",
  tenantField: "tenantId",
});

/** Example D's second version, which added `referrer`. */
export const visits = defineTable({
  name: "visits",
  namespace: "analytics",
  schema: Visit.extend({ referrer: z.string().nullable().describe("Where the visit came from.") }),
  timeField: "occurredAt",
  tenantField: "tenantId",
});
