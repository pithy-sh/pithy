// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import { BasinError } from "../error";
import {
  DEFAULT_CLOCK_SKEW,
  DEFAULT_MAX_LATENESS,
  type DedupedTables,
  defineTable,
  HOUR,
  MINUTE,
  type RowOf,
  type VariantTables,
} from "./define";

const PageView = z
  .object({
    tenantId: z.string().describe("The site."),
    sessionId: z.string().describe("The visit."),
    page: z.string().describe("The path."),
    referrerHost: z.string().nullable().describe("Where the visit came from."),
    occurredAt: z.date().describe("When the page was viewed."),
  })
  .describe("One page view.");

const Base = { sessionId: z.string(), tenantId: z.string(), occurredAt: z.date() };
const Event = z.discriminatedUnion("eventType", [
  z.object({ ...Base, eventType: z.literal("pageView"), page: z.string(), pageType: z.string() }),
  z.object({ ...Base, eventType: z.literal("click"), element: z.string(), page: z.string() }),
  z.object({ ...Base, eventType: z.literal("file_download"), file: z.string(), bytes: z.int() }),
]);

describe("defineTable stream", () => {
  it("gives a stream table a stable stream by default, and keeps fixed when asked", () => {
    const stable = defineTable({
      name: "pageViews",
      namespace: "analytics",
      schema: PageView,
      timeField: "occurredAt",
    });
    expect(stable.stream).toBe("stable");
    const fixed = defineTable({
      name: "pageViews",
      namespace: "analytics",
      schema: PageView,
      timeField: "occurredAt",
      stream: "fixed",
    });
    expect(fixed.stream).toBe("fixed");
  });

  it("records each variant's required columns, discriminator included", () => {
    const table = defineTable({ name: "events", namespace: "analytics", schema: Event, timeField: "occurredAt" });
    expect(table.discriminator?.variants.map((variant) => [variant.value, variant.required])).toEqual([
      ["pageView", ["event_type", "occurred_at", "page", "page_type", "session_id", "tenant_id"]],
      ["click", ["element", "event_type", "occurred_at", "page", "session_id", "tenant_id"]],
      ["file_download", ["bytes", "event_type", "file", "occurred_at", "session_id", "tenant_id"]],
    ]);
  });

  it("refuses, on a stable stream, a type the probe did not prove, naming the type and the fixed opt-out", () => {
    const Tagged = z.object({ tags: z.array(z.string()), occurredAt: z.date() });
    expect(() =>
      defineTable({ name: "tagged", namespace: "analytics", schema: Tagged, timeField: "occurredAt" }),
    ).toThrow(
      'tagged.tags is a list of string, which a stable stream cannot carry. Declare the table with stream: "fixed" to give each version a typed stream of its own.',
    );
    const Nested = z.object({ ctx: z.object({ seenAt: z.array(z.date()) }), occurredAt: z.date() });
    expect(() =>
      defineTable({ name: "nested", namespace: "analytics", schema: Nested, timeField: "occurredAt" }),
    ).toThrow(/nested\.ctx is a list of timestamp \(at seen_at\)/);
    expect(
      defineTable({ name: "tagged", namespace: "analytics", schema: Tagged, timeField: "occurredAt", stream: "fixed" })
        .stream,
    ).toBe("fixed");
  });

  it("carries numbers, booleans, timestamps, json and lists of numbers on a stable stream", () => {
    const Wide = z.object({
      count: z.int32(),
      total: z.int(),
      ratio: z.float32(),
      score: z.number(),
      ok: z.boolean(),
      occurredAt: z.date(),
      seen: z.date().nullable(),
      raw: z.json(),
      sizes: z.array(z.int()),
      geo: z.object({ city: z.string(), lat: z.number() }),
    });
    expect(defineTable({ name: "wide", namespace: "analytics", schema: Wide, timeField: "occurredAt" }).stream).toBe(
      "stable",
    );
  });

  it("refuses an unknown stream mode, and a stream mode on a derived table", () => {
    expect(() =>
      defineTable({
        name: "pageViews",
        namespace: "analytics",
        schema: PageView,
        timeField: "occurredAt",
        stream: "shared" as "fixed",
      }),
    ).toThrow(/stream is "stable" or "fixed"/);
    expect(() =>
      defineTable({
        name: "pageViews",
        namespace: "analytics",
        schema: PageView,
        timeField: "occurredAt",
        derived: true,
        stream: "stable",
      }),
    ).toThrow(/a derived table has no stream, so it takes no stream option/);
  });
});

describe("defineTable", () => {
  it("maps an object to its stream schema, with the defaults for lateness and skew", () => {
    const table = defineTable({
      name: "pageViews",
      namespace: "analytics",
      schema: PageView,
      timeField: "occurredAt",
      tenantField: "tenantId",
    });
    expect(table.tableName).toBe("page_views");
    expect(table.fields.map((field) => [field.name, field.type, field.required])).toEqual([
      ["occurred_at", "timestamp", true],
      ["page", "string", true],
      ["referrer_host", "string", false],
      ["session_id", "string", true],
      ["tenant_id", "string", true],
    ]);
    expect(table.maxLateness).toBe(DEFAULT_MAX_LATENESS);
    expect(table.clockSkew).toBe(DEFAULT_CLOCK_SKEW);
    expect(DEFAULT_MAX_LATENESS).toBe(HOUR);
    expect(DEFAULT_CLOCK_SKEW).toBe(5 * MINUTE);
    expect(table.timeColumn).toBe("occurred_at");
    expect(table.tenantColumn).toBe("tenant_id");
    expectTypeOf<RowOf<typeof PageView>>().toEqualTypeOf<
      {
        tenantId: string;
        sessionId: string;
        page: string;
        referrerHost: string | null;
        occurredAt: Date;
      } & { ingestTs: Date }
    >();
  });

  it("takes a table's own lateness and skew", () => {
    const table = defineTable({
      name: "pageViews",
      namespace: "analytics",
      schema: PageView,
      timeField: "occurredAt",
      maxLateness: 6 * HOUR,
      clockSkew: MINUTE,
    });
    expect([table.maxLateness, table.clockSkew]).toEqual([6 * HOUR, MINUTE]);
  });

  it("makes a three-variant union one physical table, each field nullable outside its variant", () => {
    const table = defineTable({ name: "events", namespace: "analytics", schema: Event, timeField: "occurredAt" });
    expect(table.fields.map((field) => [field.name, field.required])).toEqual([
      ["bytes", false],
      ["element", false],
      ["event_type", true],
      ["file", false],
      ["occurred_at", true],
      ["page", false],
      ["page_type", false],
      ["session_id", true],
      ["tenant_id", true],
    ]);
    expect(table.discriminator?.column).toBe("event_type");
    expect(table.discriminator?.variants.map((variant) => [variant.value, variant.name, variant.tableName])).toEqual([
      ["pageView", "pageViewEvents", "page_view_events"],
      ["click", "clickEvents", "click_events"],
      ["file_download", "fileDownloadEvents", "file_download_events"],
    ]);
    expect(table.discriminator?.variants[1]?.columns).toEqual([
      "element",
      "event_type",
      "occurred_at",
      "page",
      "session_id",
      "tenant_id",
    ]);
    type Variants = VariantTables<"events", typeof Event>;
    expectTypeOf<keyof Variants>().toEqualTypeOf<"pageViewEvents" | "clickEvents" | "fileDownloadEvents">();
    expectTypeOf<Variants["clickEvents"]["element"]>().toEqualTypeOf<string>();
    expectTypeOf<RowOf<typeof Event>["element"]>().toEqualTypeOf<string | null>();
    expectTypeOf<RowOf<typeof Event>["page"]>().toEqualTypeOf<string | null>();
    expectTypeOf<RowOf<typeof Event>["sessionId"]>().toEqualTypeOf<string>();
  });

  it("refuses a union whose variants give one column two types", () => {
    const clash = z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("a"), at: z.date(), n: z.string() }),
      z.object({ kind: z.literal("b"), at: z.date(), n: z.int() }),
    ]);
    expect(() => defineTable({ name: "clash", namespace: "app", schema: clash, timeField: "at" })).toThrow(
      /different type/,
    );
  });

  it("refuses an optional field, naming it", () => {
    const bad = z.object({ at: z.date(), referrer: z.string().optional() });
    expect(() => defineTable({ name: "visits", namespace: "app", schema: bad, timeField: "at" })).toThrow(
      /visits\.referrer is optional/,
    );
  });

  it("refuses a time field that is not a non-nullable date", () => {
    const bad = z.object({ at: z.date().nullable(), n: z.string() });
    expect(() => defineTable({ name: "visits", namespace: "app", schema: bad, timeField: "at" })).toThrow(
      /non-nullable z\.date/,
    );
    expect(() => defineTable({ name: "visits", namespace: "app", schema: bad, timeField: "n" })).toThrow(BasinError);
  });

  it("refuses maintenance Basin will not take", () => {
    expect(() =>
      defineTable({
        name: "pageViews",
        namespace: "analytics",
        schema: PageView,
        timeField: "occurredAt",
        maintenance: { compaction: { targetSizeMb: 32 } },
      }),
    ).toThrow(/64 to 512/);
  });

  it("takes false for snapshot expiration, a table that keeps every snapshot", () => {
    const table = defineTable({
      name: "pageViews",
      namespace: "analytics",
      schema: PageView,
      timeField: "occurredAt",
      maintenance: { snapshotExpiration: false },
    });
    expect(table.maintenance).toEqual({ snapshotExpiration: false });
    expect(() =>
      defineTable({
        name: "pageViews",
        namespace: "analytics",
        schema: PageView,
        timeField: "occurredAt",
        maintenance: { snapshotExpiration: { maxSnapshotAge: "7d", minSnapshotsToKeep: 0 } },
      }),
    ).toThrow(/at least one snapshot to keep/);
  });

  it("takes a snapshot age in days, hours, minutes or seconds, as Basin does, and refuses any other unit", () => {
    const expiring = (maxSnapshotAge: string) => () =>
      defineTable({
        name: "pageViews",
        namespace: "analytics",
        schema: PageView,
        timeField: "occurredAt",
        maintenance: { snapshotExpiration: { maxSnapshotAge, minSnapshotsToKeep: 1 } },
      });
    for (const age of ["7d", "48h", "30m", "90s"]) expect(expiring(age)).not.toThrow();
    for (const age of ["1w", "7", "7 d", "1.5h", "d"]) {
      expect(expiring(age)).toThrow(`pageViews: snapshotExpiration.maxSnapshotAge is "${age}".`);
      expect(expiring(age)).toThrow(/a whole number and d, h, m or s, such as "7d"/);
    }
  });

  it("takes staleAfter as a duration, held in ms, and none by default", () => {
    const table = (staleAfter?: string) =>
      defineTable({
        name: "pageViews",
        namespace: "analytics",
        schema: PageView,
        timeField: "occurredAt",
        ...(staleAfter === undefined ? {} : { staleAfter }),
      });
    expect(table("2h").staleAfter).toBe(2 * HOUR);
    expect(table("30m").staleAfter).toBe(30 * MINUTE);
    expect(table().staleAfter).toBeUndefined();
  });

  it("refuses a malformed staleAfter at definition time", () => {
    for (const staleAfter of ["2", "0h", "1.5h", "2 hours", "1w", ""]) {
      const define = () =>
        defineTable({
          name: "pageViews",
          namespace: "analytics",
          schema: PageView,
          timeField: "occurredAt",
          staleAfter,
        });
      expect(define).toThrow(BasinError);
      expect(define).toThrow(
        `pageViews: staleAfter is "${staleAfter}". Basin takes a whole number above 0 and d, h, m or s, such as "2h".`,
      );
    }
  });

  it("refuses staleAfter on a derived table, which has no sink", () => {
    expect(() =>
      defineTable({
        name: "rollup",
        namespace: "analytics",
        schema: PageView,
        timeField: "occurredAt",
        derived: true,
        staleAfter: "1d",
      }),
    ).toThrow("rollup: a derived table has no sink, so it takes no staleAfter.");
  });

  it("refuses a namespace or a name Basin cannot carry", () => {
    expect(() =>
      defineTable({ name: "pageViews", namespace: "Analytics", schema: PageView, timeField: "occurredAt" }),
    ).toThrow(BasinError);
    expect(() =>
      defineTable({ name: "page_views", namespace: "analytics", schema: PageView, timeField: "occurredAt" }),
    ).toThrow(BasinError);
  });
});

const Session = z
  .object({
    tenantId: z.string().describe("The site."),
    sessionId: z.string().describe("The visit."),
    startedAt: z.date().describe("When the visit began."),
    closedAt: z.date().describe("When this aggregate was written."),
    pageViews: z.int().describe("Pages viewed so far."),
    exitPage: z.string().nullable().describe("The last page, once known."),
  })
  .describe("One visit's aggregate.");

describe("latest wins", () => {
  it("records the key, the ordering column and the fixed-per-key column, as columns", () => {
    const table = defineTable({
      name: "sessions",
      namespace: "analytics",
      schema: Session,
      timeField: "startedAt",
      latestWins: { key: ["tenantId", "sessionId"], orderBy: "closedAt", fixedPerKey: "startedAt" },
    });
    expect(table.latestWins).toEqual({
      key: ["tenant_id", "session_id"],
      orderColumn: "closed_at",
      fixedColumn: "started_at",
    });
    expect(table.dedupe).toBeUndefined();
  });

  it("takes one key field as well as a tuple, and no fixed-per-key column", () => {
    const table = defineTable({
      name: "sessions",
      namespace: "analytics",
      schema: Session,
      timeField: "startedAt",
      latestWins: { key: "sessionId", orderBy: "closedAt" },
    });
    expect(table.latestWins).toEqual({ key: ["session_id"], orderColumn: "closed_at", fixedColumn: undefined });
  });

  it("refuses a key, an ordering or a fixed-per-key field that is not a field, naming it", () => {
    const define = (latestWins: { key: string | string[]; orderBy: string; fixedPerKey?: string }) =>
      defineTable({
        name: "sessions",
        namespace: "analytics",
        schema: Session,
        timeField: "startedAt",
        latestWins: latestWins as never,
      });
    expect(() => define({ key: "visitId", orderBy: "closedAt" })).toThrow(
      /sessions: latestWins\.key "visitId" is not a field/,
    );
    expect(() => define({ key: "sessionId", orderBy: "seenAt" })).toThrow(
      /latestWins\.orderBy "seenAt" is not a field/,
    );
    expect(() => define({ key: "sessionId", orderBy: "closedAt", fixedPerKey: "endedAt" })).toThrow(
      /latestWins\.fixedPerKey "endedAt" is not a field/,
    );
    expect(() => define({ key: [], orderBy: "closedAt" })).toThrow(/latestWins\.key names no field/);
  });

  it("refuses a nullable key or ordering field, and a fixed-per-key field that is not a non-nullable date", () => {
    const define = (latestWins: { key: string; orderBy: string; fixedPerKey?: string }) =>
      defineTable({
        name: "sessions",
        namespace: "analytics",
        schema: Session,
        timeField: "startedAt",
        latestWins: latestWins as never,
      });
    expect(() => define({ key: "exitPage", orderBy: "closedAt" })).toThrow(/sessions\.exitPage is nullable/);
    expect(() => define({ key: "sessionId", orderBy: "exitPage" })).toThrow(/sessions\.exitPage is nullable/);
    expect(() => define({ key: "sessionId", orderBy: "closedAt", fixedPerKey: "pageViews" })).toThrow(
      /sessions\.pageViews must be a non-nullable z\.date\(\) to be fixed per key/,
    );
  });

  it("refuses a key that is a list, a struct or json, which cannot partition a window", () => {
    const Tagged = z
      .object({
        tags: z.array(z.string()).describe("Tags."),
        at: z.date().describe("When."),
      })
      .describe("A tagged row.");
    expect(() =>
      defineTable({
        name: "tagged",
        namespace: "app",
        schema: Tagged,
        timeField: "at",
        latestWins: { key: "tags", orderBy: "at" },
      }),
    ).toThrow(/tagged\.tags is a list/);
  });

  it("refuses latest wins and a dedupe key on one table", () => {
    expect(() =>
      defineTable({
        name: "sessions",
        namespace: "analytics",
        schema: Session,
        timeField: "startedAt",
        latestWins: { key: "sessionId", orderBy: "closedAt" },
        dedupe: { key: "sessionId" },
      }),
    ).toThrow(/sessions: a table takes latestWins or dedupe, not both/);
  });

  it("needs the key in every variant of a union table", () => {
    expect(() =>
      defineTable({
        name: "events",
        namespace: "analytics",
        schema: Event,
        timeField: "occurredAt",
        latestWins: { key: "page", orderBy: "occurredAt" },
      }),
    ).toThrow(/events: latestWins\.key "page" is not a field of every variant/);
  });
});

describe("a dedupe key", () => {
  const Click = z
    .object({
      eventId: z.string().describe("The client's id for the event, the same on every retry."),
      tenantId: z.string().describe("The site."),
      element: z.string().describe("The element clicked."),
      occurredAt: z.date().describe("When it happened."),
    })
    .describe("One click.");

  it("records the key and the fixed-per-key column, and types a deduped virtual table", () => {
    const table = defineTable({
      name: "clicks",
      namespace: "analytics",
      schema: Click,
      timeField: "occurredAt",
      dedupe: { key: "eventId", fixedPerKey: "occurredAt" },
    });
    expect(table.dedupe).toEqual({ key: ["event_id"], fixedColumn: "occurred_at" });
    expect(table.latestWins).toBeUndefined();
    expectTypeOf<keyof DedupedTables<"clicks", typeof Click, true>>().toEqualTypeOf<"clicksDeduped">();
    expectTypeOf<DedupedTables<"clicks", typeof Click, true>["clicksDeduped"]["eventId"]>().toEqualTypeOf<string>();
    expectTypeOf<keyof DedupedTables<"clicks", typeof Click, false>>().toEqualTypeOf<never>();
  });

  it("names a deduped virtual table for each variant of a union table too", () => {
    type Names = keyof DedupedTables<"events", typeof Event, true>;
    expectTypeOf<Names>().toEqualTypeOf<
      "eventsDeduped" | "pageViewEventsDeduped" | "clickEventsDeduped" | "fileDownloadEventsDeduped"
    >();
    const table = defineTable({
      name: "events",
      namespace: "analytics",
      schema: Event,
      timeField: "occurredAt",
      dedupe: { key: ["sessionId", "occurredAt"] },
    });
    expect(table.dedupe?.key).toEqual(["session_id", "occurred_at"]);
    expect(table.dedupe?.fixedColumn).toBeUndefined();
  });

  it("refuses a dedupe key that is not a field", () => {
    expect(() =>
      defineTable({
        name: "clicks",
        namespace: "analytics",
        schema: Click,
        timeField: "occurredAt",
        dedupe: { key: "clickId" as never },
      }),
    ).toThrow(/clicks: dedupe\.key "clickId" is not a field/);
  });
});

const PageDay = z
  .object({
    tenantId: z.string().describe("The site."),
    page: z.string().describe("The path."),
    day: z.date().describe("The UTC day the views fell on."),
    views: z.int().describe("Views that day."),
  })
  .describe("One page's views on one day.");

describe("a derived table", () => {
  const derived = { name: "pageViewsDaily", namespace: "analytics", schema: PageDay, timeField: "day" } as const;

  it("is marked derived, and a table that sets nothing is not", () => {
    expect(defineTable({ ...derived, tenantField: "tenantId", derived: true }).derived).toBe(true);
    expect(defineTable(derived).derived).toBe(false);
  });

  it("refuses ingest lateness and skew, which describe a stream it does not have", () => {
    expect(() => defineTable({ ...derived, derived: true, maxLateness: HOUR })).toThrow(
      /pageViewsDaily: a derived table has no stream, so it takes no maxLateness/,
    );
    expect(() => defineTable({ ...derived, derived: true, clockSkew: MINUTE })).toThrow(
      /pageViewsDaily: a derived table has no stream, so it takes no clockSkew/,
    );
  });

  it("refuses latest wins and a dedupe key: a rerun replaces its window, so it never holds a stale or repeated copy", () => {
    expect(() =>
      defineTable({ ...derived, derived: true, latestWins: { key: ["tenantId", "page", "day"], orderBy: "views" } }),
    ).toThrow(/pageViewsDaily: a derived table takes no latestWins/);
    expect(() => defineTable({ ...derived, derived: true, dedupe: { key: ["tenantId", "page", "day"] } })).toThrow(
      /pageViewsDaily: a derived table takes no dedupe/,
    );
  });
});
