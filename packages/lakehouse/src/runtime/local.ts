// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type Basin, type BasinDatabase, createBasin } from "@pithy-sh/basin/src/basin";
import type { QueryEvent } from "@pithy-sh/basin/src/read/driver";
import type { Fetch } from "@pithy-sh/basin/src/rest/http";
import type { Table } from "@pithy-sh/basin/src/table/define";
import type { VersionManifest } from "@pithy-sh/basin/src/versions/manifest";
import { commandName } from "@pithy-sh/core/src/cli/command";
import { type Compilable, Kysely } from "kysely";
import type { LakehouseDefinition } from "../define/lakehouse";
import { basinSystemJobs } from "../define/systemJobs";
import { LakehouseNotSyncedError } from "../error/errors";
import { shielded, translated } from "../error/wrap";
import { streamTakes } from "../lock/lockfile";
import type { Lakehouse } from "./createLakehouse";
import { DeferredBasinDialect, recompiled } from "./deferredDialect";
import { type DevOrigin, fetchLocalVersions, LOCAL_ACCOUNT_ID, localLakehouseBucket } from "./devOrigin";

/** What {@link createLocalLakehouse} reads besides the definition and the origin. */
export interface LocalLakehouseOptions {
  readonly fetch?: Fetch;
  readonly onQuery?: (event: QueryEvent) => void;
  readonly now?: () => Date;
}

/**
 * One lakehouse's surface under `pithy dev`: the same one {@link createLakehouse} builds, served by the local
 * lakehouse service at `dev.origin` rather than by Basin.
 *
 * Queries and inserts go to the service over the same HTTP paths Basin's take, with the session's token and never
 * the runtime token, and every insert goes over HTTP whatever stream bindings the Worker holds. The version manifest
 * is read from the service once per request, on the first call that needs it, so a table `pithy dev` synced after
 * the Worker started is read at its new version.
 */
export function createLocalLakehouse<const T extends readonly Table[]>(
  definition: LakehouseDefinition<string, T>,
  dev: DevOrigin,
  options: LocalLakehouseOptions = {},
): Lakehouse<T> {
  const bucket = localLakehouseBucket(definition.name);
  const fetch = options.fetch === undefined ? {} : { fetch: options.fetch };
  let loaded: Promise<{ basin: Basin<T>; versions: VersionManifest }> | undefined;
  const load = () => {
    loaded ??= fetchLocalVersions(dev, bucket, options.fetch).then((versions) => ({
      versions,
      basin: createBasin({
        tables: definition.tables,
        versions,
        sql: { accountId: LOCAL_ACCOUNT_ID, bucket, token: dev.token, endpoint: dev.origin, ...fetch },
        ingest: { token: dev.token, ...fetch },
        systemJobs: basinSystemJobs(definition),
        ...(options.onQuery === undefined ? {} : { onQuery: options.onQuery }),
        ...(options.now === undefined ? {} : { now: options.now }),
      }),
    }));
    return loaded;
  };
  const resolve = async () => (await load()).basin;

  const db = shielded(new Kysely<BasinDatabase<T>>({ dialect: new DeferredBasinDialect(resolve) }));
  const surface: Record<string, unknown> = { db };
  surface.execute = (query: Compilable<unknown>) =>
    translated(async () => {
      const resolved = await resolve();
      const compiled = query.compile();
      return resolved.execute({ compile: () => recompiled(resolved, compiled) });
    });
  surface.compile = (query: Compilable<unknown>) =>
    translated(async () => recompiled(await resolve(), query.compile()));
  for (const table of definition.tables) {
    surface[table.name] = Object.freeze({
      insert: (rows: readonly unknown[]) =>
        translated(async () => {
          const { basin, versions } = await load();
          const newest = versions.tables[table.name]?.versions.at(-1);
          if (newest === undefined || !streamTakes(newest, table.fields)) {
            throw new LakehouseNotSyncedError({
              message: `${definition.name}.${table.name} has changed since it was last synced locally. Nothing was sent.`,
              action: `${commandName("dev")} syncs a local table when its definition changes. Save the file again, or restart it.`,
              detail: `the newest local version of ${table.name}, ${newest?.tableName ?? "none"}, has a different schema from its Zod object`,
            });
          }
          return basin.insert(table.name as never, rows as never);
        }),
      query: () => (db as unknown as { selectFrom(name: string): unknown }).selectFrom(table.name),
    });
  }
  return Object.freeze(surface) as Lakehouse<T>;
}
