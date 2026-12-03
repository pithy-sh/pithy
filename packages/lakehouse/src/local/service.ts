// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { randomBytes, timingSafeEqual } from "node:crypto";
import { rm } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { type BasinEmulator, startBasinEmulator } from "@pithy-sh/basin/src/emulator/emulator";
import { statePath } from "@pithy-sh/basin/src/emulator/state";
import { withEndpoints } from "@pithy-sh/basin/src/emulator/versions";
import { BasinError } from "@pithy-sh/basin/src/error";
import type { Table } from "@pithy-sh/basin/src/table/define";
import type { VersionManifest } from "@pithy-sh/basin/src/versions/manifest";
import { z } from "zod";
import type { LakehouseDefinition } from "../define/lakehouse";
import { LakehouseInvalidConfigError } from "../error/errors";
import { devOriginValue, LOCAL_ACCOUNT_ID, localLakehouseBucket } from "../runtime/devOrigin";
import {
  type LakehouseSpec,
  type LocalSyncReport,
  lakehouseSpec,
  RESET_PATH,
  SYNC_PATH,
  type TableSpec,
} from "./client";

/** How {@link startLocalLakehouses} is configured. */
export interface LocalLakehouseOptions {
  /**
   * The directory `pithy dev` hands wrangler as `--persist-to`. The DuckDB files go in `<persistTo>/v3/basin/`, beside
   * wrangler's `v3/d1`, so whatever clears the project's local wrangler state clears them too.
   */
  readonly persistTo: string;
  /** The bearer token every request must carry. Default: a random one. */
  readonly token?: string;
  /** The loopback port. Default: one the system picks. */
  readonly port?: number;
  /** The clock each row's `__ingest_ts` is read from. */
  readonly now?: () => Date;
}

/** The local lakehouses of one project: one emulator per lakehouse behind one loopback origin. */
export interface LocalLakehouses {
  /** `http://127.0.0.1:<port>`. */
  readonly origin: string;
  readonly token: string;
  /** The value of `PITHY_LAKEHOUSE_ORIGIN`: the origin with the token as its password. */
  readonly devVar: string;
  /** The directory holding every DuckDB file and version manifest: `<persistTo>/v3/basin/`. */
  readonly path: string;
  /** Bring each lakehouse's local tables in line with its definition, as `pithy lakehouse sync` brings Basin's. */
  sync(definitions: readonly LakehouseDefinition[]): Promise<LocalSyncReport[]>;
  /** One lakehouse's version manifest, every live stream ingesting at {@link origin}. */
  versions(lakehouse: string): VersionManifest | undefined;
  /** Remove every local table and manifest, then sync each lakehouse again from what it last synced. */
  reset(): Promise<void>;
  /** Stop listening and close every file. */
  close(): Promise<void>;
}

/** The largest request body read: Basin's own 5 MB ingest limit. */
const MAX_BODY_BYTES = 5 * 1024 * 1024;

const QUERY_PATH = /^\/api\/v1\/accounts\/[^/]+\/basin-sql\/query\/([^/]+)$/;
const INGEST_PATH = /^\/ingest\/([0-9a-f]{32})$/;
const VERSIONS_PATH = /^\/versions\/([^/]+)$/;
const BUCKET_PATH = /^\/buckets\/([^/]+)\/(replace-window|backfill-day|clear-day|delete-rows)$/;

const Scalar = z.union([z.string(), z.number(), z.boolean()]).describe("A value a column is matched against.");

const StreamFieldBody = z.custom<TableSpec["fields"][number]>(
  (value) => typeof value === "object" && value !== null && typeof (value as { name?: unknown }).name === "string",
  "Expected a stream field.",
);

const SyncBody = z
  .object({
    lakehouses: z
      .array(
        z
          .object({
            name: z.string().min(1).describe("The lakehouse's name."),
            tables: z
              .array(
                z
                  .object({
                    name: z.string().min(1).describe("The table, as defineTable names it."),
                    namespace: z.string().min(1).describe("Its namespace."),
                    tableName: z.string().min(1).describe("Its snake_case table name, before the version hash."),
                    fields: z.array(StreamFieldBody.describe("One column.")).describe("Its stream fields."),
                    derived: z.boolean().describe("Whether only materialize() writes it."),
                    timeColumn: z.string().min(1).describe("The column reads are bounded on."),
                    stream: z
                      .enum(["stable", "fixed"])
                      .optional()
                      .describe("How a new version's rows reach it. Absent is fixed."),
                    variants: z
                      .object({
                        column: z.string().min(1).describe("The discriminator column."),
                        required: z
                          .record(z.string(), z.array(z.string()).describe("The columns that variant requires."))
                          .describe("Each variant's required columns, by discriminator value."),
                      })
                      .optional()
                      .describe("A union table's variants, as its pipeline guards them."),
                  })
                  .describe("One table's spec."),
              )
              .describe("Its tables."),
          })
          .describe("One lakehouse."),
      )
      .describe("The lakehouses to sync."),
  })
  .describe("A sync of local tables.");

const Isodate = z.iso.datetime({ offset: true }).describe("A moment, ISO-8601.");

const ReplaceWindowBody = z
  .object({
    namespace: z.string().min(1).describe("The table's namespace."),
    table: z.string().min(1).describe("The version's physical table."),
    scope: z
      .object({
        timeColumn: z.string().min(1).describe("The column the window bounds."),
        from: Isodate,
        to: Isodate,
        equals: z.record(z.string().describe("A column."), Scalar).describe("The columns the window is scoped to."),
      })
      .describe("The window replaced."),
    records: z.array(z.record(z.string(), z.unknown()).describe("One encoded row.")).describe("The window's rows."),
  })
  .describe("One window write.");

const BackfillDayBody = z
  .object({
    namespace: z.string().min(1).describe("The table's namespace."),
    table: z.string().min(1).describe("The version's physical table."),
    scope: z
      .object({
        timeColumn: z.string().min(1).describe("The column the day bounds."),
        from: Isodate,
        to: Isodate,
        key: z
          .array(z.string().min(1).describe("A column."))
          .optional()
          .describe("The columns one row is named by. Absent for an append."),
        order: z.string().min(1).optional().describe("On a latest-wins table, the column a read keeps the highest of."),
      })
      .describe("The day written."),
    records: z.array(z.record(z.string(), z.unknown()).describe("One encoded row.")).describe("The day's rows."),
  })
  .describe("One backfilled day.");

const ClearDayBody = z
  .object({
    namespace: z.string().min(1).describe("The table's namespace."),
    table: z.string().min(1).describe("The older version's physical table."),
    scope: z
      .object({
        timeColumn: z.string().min(1).describe("The column the day bounds."),
        from: Isodate,
        to: Isodate,
        key: z.array(z.string().min(1).describe("A column.")).min(1).describe("The columns one row is named by."),
        order: z.string().min(1).optional().describe("On a latest-wins table, the column a read keeps the highest of."),
      })
      .describe("The day cleared."),
    records: z
      .array(z.record(z.string(), z.unknown()).describe("One encoded row."))
      .describe("The rows the day wrote into the newest version."),
    dryRun: z.boolean().optional().describe("Count what would go, and remove nothing."),
  })
  .describe("One older version's day, cleared of the keys a backfill wrote.");

const DeleteRowsBody = z
  .object({
    namespace: z.string().min(1).describe("The table's namespace."),
    table: z.string().min(1).describe("The version's physical table."),
    filter: z
      .object({
        equals: z.record(z.string().describe("A column."), Scalar).describe("The columns rows must equal."),
        ingestBefore: Isodate.optional(),
      })
      .describe("Which rows go."),
  })
  .describe("One row delete.");

/**
 * A table spec as the emulator's sync reads it. The emulator reads a table's name, namespace, table name, fields,
 * whether it is derived, its time column, its stream mode and its variants' required columns, never its Zod object,
 * which does not cross the wire.
 */
function syncedTable(spec: TableSpec): Table {
  const { variants, ...rest } = spec;
  return {
    ...rest,
    stream: spec.stream ?? "fixed",
    discriminator:
      variants === undefined
        ? undefined
        : {
            column: variants.column,
            variants: Object.entries(variants.required).map(([value, required]) => ({ value, required })),
          },
  } as unknown as Table;
}

class TooLarge extends Error {}

function answer(response: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  response.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(text) });
  response.end(text);
}

function refuse(response: ServerResponse, status: number, code: number, message: string): void {
  answer(response, status, { success: false, result: null, errors: [{ code, message }], messages: [] });
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).byteLength;
    if (size > MAX_BODY_BYTES) throw new TooLarge();
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function authorized(request: IncomingMessage, token: string): boolean {
  const given = Buffer.from(request.headers.authorization ?? "");
  const expected = Buffer.from(`Bearer ${token}`);
  return given.byteLength === expected.byteLength && timingSafeEqual(given, expected);
}

function json(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Start the project's local lakehouses: one `@pithy-sh/basin` emulator per lakehouse, each its own DuckDB file under
 * `<persistTo>/v3/basin/`, behind one loopback origin that mirrors the Basin SQL REST contract.
 *
 * `pithy dev` starts it in its supervising process, never in a Worker, and publishes {@link LocalLakehouses.devVar}
 * to every Worker it runs. The origin serves:
 *
 * - `POST /api/v1/accounts/local/basin-sql/query/{bucket}`, Basin SQL's query route, for each lakehouse's bucket;
 * - `POST /ingest/{streamId}`, standing in for each live stream's endpoint and binding;
 * - `GET /versions/{bucket}`, the version manifest the runtime unions reads over;
 * - `POST /sync`, which syncs local tables from the specs a process that loaded the definitions sends;
 * - `POST /buckets/{bucket}/replace-window`, `/backfill-day`, `/clear-day` and `/delete-rows`, the writer
 *   `materialize()` and `backfill()` run through and the deleter a delete runs through, so a CLI run reaches the files
 *   the session holds open;
 * - `POST /reset`, which empties every table.
 *
 * Every request carries the session's bearer token, so nothing else on the machine reads or writes it. Every Worker
 * in the project reads the same files, as every Worker reads the same local D1.
 */
export async function startLocalLakehouses(options: LocalLakehouseOptions): Promise<LocalLakehouses> {
  const token = options.token ?? randomBytes(24).toString("hex");
  const path = statePath({ persistTo: options.persistTo });
  const emulators = new Map<string, BasinEmulator>();
  const specs = new Map<string, LakehouseSpec>();
  let origin = "";

  const emulatorFor = async (lakehouse: string): Promise<BasinEmulator> => {
    const found = emulators.get(lakehouse);
    if (found !== undefined) return found;
    const started = await startBasinEmulator({
      persistTo: options.persistTo,
      accountId: LOCAL_ACCOUNT_ID,
      bucket: localLakehouseBucket(lakehouse),
      token,
      backfillMakesTables: true,
      ...(options.now === undefined ? {} : { now: options.now }),
    });
    emulators.set(lakehouse, started);
    return started;
  };
  const byBucket = (bucket: string) =>
    [...emulators.entries()].find(([name]) => localLakehouseBucket(name) === bucket)?.[1];
  const byStream = (streamId: string) =>
    [...emulators.values()].find((emulator) =>
      Object.values(emulator.versions.tables).some((entry) =>
        entry.versions.some((version) => version.streamId === streamId),
      ),
    );

  const syncSpecs = async (next: readonly LakehouseSpec[]): Promise<LocalSyncReport[]> => {
    const reports: LocalSyncReport[] = [];
    for (const spec of next) {
      const emulator = await emulatorFor(spec.name);
      const before = emulator.versions;
      const after = await emulator.sync(spec.tables.map(syncedTable));
      specs.set(spec.name, spec);
      reports.push({
        lakehouse: spec.name,
        bucket: emulator.bucket,
        tables: spec.tables.map((table) => {
          const newest = after.tables[table.name]?.versions.at(-1)?.tableName ?? "";
          return {
            table: table.name,
            tableName: newest,
            minted: before.tables[table.name]?.versions.at(-1)?.tableName !== newest,
          };
        }),
      });
    }
    return reports;
  };

  const closeEmulators = async () => {
    const running = [...emulators.values()];
    emulators.clear();
    for (const emulator of running) await emulator.close();
  };

  const reset = async () => {
    const last = [...specs.values()];
    await closeEmulators();
    await rm(path, { recursive: true, force: true });
    await syncSpecs(last);
  };

  const proxy = async (response: ServerResponse, emulator: BasinEmulator, pathname: string, text: string) => {
    const forwarded = await fetch(`${emulator.origin}${pathname}`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: text,
    });
    const body = await forwarded.text();
    response.writeHead(forwarded.status, {
      "content-type": forwarded.headers.get("content-type") ?? "application/json",
      "content-length": Buffer.byteLength(body),
    });
    response.end(body);
  };

  const succeed = (response: ServerResponse, result: unknown) => answer(response, 200, { success: true, result });
  const fail = (response: ServerResponse, error: unknown) => {
    const failure =
      error instanceof BasinError
        ? { kind: error.kind, message: error.message, status: error.status ?? 400 }
        : error instanceof z.ZodError
          ? {
              kind: "refused",
              message: `The request is not valid: ${error.issues[0]?.message ?? "invalid"}.`,
              status: 400,
            }
          : { kind: "refused", message: "The local lakehouse could not do that.", status: 500 };
    answer(response, failure.status, { success: false, failure });
  };

  const onBucket = async (response: ServerResponse, bucket: string, operation: string, text: string) => {
    const emulator = byBucket(bucket);
    if (emulator === undefined) {
      fail(response, new BasinError("not_found", `No lakehouse here keeps ${bucket}.`, { status: 404 }));
      return;
    }
    try {
      if (operation === "replace-window") {
        const body = ReplaceWindowBody.parse(json(text));
        const scope = { ...body.scope, from: new Date(body.scope.from), to: new Date(body.scope.to) };
        succeed(response, await emulator.writer.replaceWindow(body.namespace, body.table, scope, body.records));
        return;
      }
      if (operation === "backfill-day") {
        const body = BackfillDayBody.parse(json(text));
        const scope = {
          timeColumn: body.scope.timeColumn,
          from: new Date(body.scope.from),
          to: new Date(body.scope.to),
          key: body.scope.key,
          ...(body.scope.order === undefined ? {} : { order: body.scope.order }),
        };
        succeed(response, await emulator.writer.backfillDay(body.namespace, body.table, scope, body.records));
        return;
      }
      if (operation === "clear-day") {
        const body = ClearDayBody.parse(json(text));
        const scope = {
          timeColumn: body.scope.timeColumn,
          from: new Date(body.scope.from),
          to: new Date(body.scope.to),
          key: body.scope.key,
          ...(body.scope.order === undefined ? {} : { order: body.scope.order }),
        };
        succeed(
          response,
          await emulator.writer.clearDay(body.namespace, body.table, scope, body.records, {
            dryRun: body.dryRun === true,
          }),
        );
        return;
      }
      const body = DeleteRowsBody.parse(json(text));
      const filter = {
        equals: body.filter.equals,
        ...(body.filter.ingestBefore === undefined ? {} : { ingestBefore: new Date(body.filter.ingestBefore) }),
      };
      succeed(response, await emulator.deleter.deleteRows(body.namespace, body.table, filter));
    } catch (error) {
      fail(response, error);
    }
  };

  const handle = async (request: IncomingMessage, response: ServerResponse) => {
    if (!authorized(request, token)) {
      request.resume();
      refuse(response, 401, 10000, "Authentication error");
      return;
    }
    const pathname = new URL(request.url ?? "/", "http://local").pathname;
    const versions = VERSIONS_PATH.exec(pathname);
    if (request.method === "GET" && versions !== null) {
      request.resume();
      const emulator = byBucket(decodeURIComponent(versions[1] as string));
      if (emulator === undefined) refuse(response, 404, 7003, `No lakehouse here keeps ${versions[1]}.`);
      else answer(response, 200, withEndpoints(emulator.versions, origin));
      return;
    }
    if (request.method !== "POST") {
      request.resume();
      refuse(response, 404, 7003, `Could not route to ${pathname}.`);
      return;
    }
    let text: string;
    try {
      text = await readBody(request);
    } catch (error) {
      if (!(error instanceof TooLarge)) throw error;
      refuse(response, 413, 1002, `The body is larger than ${MAX_BODY_BYTES} bytes.`);
      request.destroy();
      return;
    }
    if (pathname === RESET_PATH) {
      await reset();
      succeed(response, null);
      return;
    }
    if (pathname === SYNC_PATH) {
      try {
        succeed(response, await syncSpecs(SyncBody.parse(json(text)).lakehouses));
      } catch (error) {
        fail(response, error);
      }
      return;
    }
    const bucket = BUCKET_PATH.exec(pathname);
    if (bucket !== null) {
      await onBucket(response, decodeURIComponent(bucket[1] as string), bucket[2] as string, text);
      return;
    }
    const query = QUERY_PATH.exec(pathname);
    const ingest = INGEST_PATH.exec(pathname);
    const emulator =
      query !== null
        ? byBucket(decodeURIComponent(query[1] as string))
        : ingest !== null
          ? byStream(ingest[1] as string)
          : undefined;
    if (emulator === undefined) {
      refuse(response, 404, 7003, `Could not route to ${pathname}.`);
      return;
    }
    await proxy(response, emulator, pathname, text);
  };

  const server = createServer((request, response) => {
    void handle(request, response).catch(() => {
      if (!response.headersSent) refuse(response, 500, 10001, "The local lakehouse failed.");
      else response.end();
    });
  });
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(options.port ?? 0, "127.0.0.1", () => resolve());
    });
  } catch (error) {
    throw new LakehouseInvalidConfigError(
      {
        message: `The local lakehouse could not listen on 127.0.0.1:${options.port ?? 0}.`,
        detail: String(error),
      },
      { cause: error },
    );
  }
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  let closed = false;

  return {
    origin,
    token,
    devVar: devOriginValue({ origin, token }),
    path,
    sync: (definitions) => syncSpecs(definitions.map(lakehouseSpec)),
    versions: (lakehouse) => {
      const emulator = emulators.get(lakehouse);
      return emulator === undefined ? undefined : withEndpoints(emulator.versions, origin);
    },
    reset,
    async close() {
      if (closed) return;
      closed = true;
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await closeEmulators();
    },
  };
}
