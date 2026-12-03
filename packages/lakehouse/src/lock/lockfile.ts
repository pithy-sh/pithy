// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { StreamField } from "@pithy-sh/basin/src/pipelines/client";
import { type TableVersion, VersionManifest } from "@pithy-sh/basin/src/versions/manifest";
import { z } from "zod";
import { LAKEHOUSE_SYNC, LakehouseInvalidConfigError } from "../error/errors";

/** The lockfile's name, at the project root beside the root `pithy.config.ts`. */
export const LOCKFILE_NAME = "lakehouse.lock.json";

/** One lakehouse in one environment: where it lives, and every version of every table it holds. */
export const LakehouseLock = z
  .object({
    accountId: z.string().min(1).describe("The Cloudflare account the bucket, streams and sinks live in."),
    bucket: z.string().min(3).describe("The R2 bucket holding the lakehouse's Basin Catalog."),
    prefix: z
      .string()
      .regex(/^[a-z][a-z0-9_]*$/)
      .describe("The prefix every stream, sink and pipeline of this lakehouse and environment is named with."),
    versions: VersionManifest.describe("Every table's schema versions, as `pithy lakehouse sync` left them."),
    maintenance: z
      .object({
        tokenId: z.string().min(1).describe("The id of the account token the catalog holds for compaction."),
        permissions: z
          .array(z.string().describe("A Cloudflare permission group, by display name."))
          .describe("The Cloudflare permission groups that token was minted with."),
      })
      .optional()
      .describe(
        "The maintenance token sync last stored in the catalog. Sync stores one in every catalog; a token whose id or permissions differ from it is replaced.",
      ),
    snapshotExpiration: z
      .record(
        z.string().describe("A table, as defineTable names it."),
        z
          .object({
            maxSnapshotAge: z.string().min(1).describe("How old a snapshot gets before maintenance expires it."),
            minSnapshotsToKeep: z.int().min(1).describe("How many snapshots are kept whatever their age."),
          })
          .nullable()
          .describe("The expiration sync applied, or `null` when the table keeps every snapshot."),
      )
      .optional()
      .describe(
        "The snapshot expiration sync last applied to every version of each table. A table is absent while a version of it waits for its table, and the whole field until a sync records one.",
      ),
  })
  .describe("One lakehouse in one environment.");
export type LakehouseLock = z.infer<typeof LakehouseLock>;

/** The lockfile: environment → lakehouse name → what `pithy lakehouse sync` last made there. */
export const Lockfile = z
  .object({
    format: z.literal(1).describe("The lockfile's own format."),
    environments: z
      .record(
        z.string().describe("An environment."),
        z.record(z.string().describe("A lakehouse name."), LakehouseLock).describe("Each lakehouse, by name."),
      )
      .describe("Each environment `pithy lakehouse sync` has run in."),
  })
  .describe("The lakehouse lockfile. Commit it: the Worker reads it to know every table version it reads.");
export type Lockfile = z.infer<typeof Lockfile>;

/** A lockfile with nothing synced. */
export const EMPTY_LOCKFILE: Lockfile = { format: 1, environments: {} };

/** Parse a lockfile, refusing one that does not validate. */
export function parseLockfile(value: unknown): Lockfile {
  const parsed = Lockfile.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new LakehouseInvalidConfigError({
      message: `${LOCKFILE_NAME} is not valid.`,
      action: `Restore ${LOCKFILE_NAME} from version control, or run \`${LAKEHOUSE_SYNC}\` for each environment to rewrite it.`,
      detail: `${issue?.path.join(".") ?? ""} ${issue?.message ?? ""}`.trim(),
    });
  }
  return parsed.data;
}

/** One lakehouse's entry for one environment, or `undefined` when sync has never run there. */
export function lockEntry(lock: Lockfile, environment: string, lakehouse: string): LakehouseLock | undefined {
  return lock.environments[environment]?.[lakehouse];
}

/** A copy of the lockfile with one entry set, leaving every other environment and lakehouse as it was. */
export function withLockEntry(lock: Lockfile, environment: string, lakehouse: string, entry: LakehouseLock): Lockfile {
  return {
    format: 1,
    environments: {
      ...lock.environments,
      [environment]: { ...(lock.environments[environment] ?? {}), [lakehouse]: entry },
    },
  };
}

/** A copy of the lockfile without one entry. An environment left with no lakehouse is dropped. */
export function withoutLockEntry(lock: Lockfile, environment: string, lakehouse: string): Lockfile {
  const { [lakehouse]: _removed, ...rest } = lock.environments[environment] ?? {};
  const { [environment]: _environment, ...others } = lock.environments;
  return { format: 1, environments: Object.keys(rest).length === 0 ? others : { ...others, [environment]: rest } };
}

/** Sort an object's keys, deeply, so the same lockfile always serializes to the same bytes. */
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sorted((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
}

/**
 * Whether a locked version's stream takes rows of these fields. A stream's schema is fixed when it is made, so a
 * table whose Zod object changed after the last sync has no stream yet: its newest locked version takes the old
 * fields, and Basin drops what does not match them without refusing the request.
 */
export function streamTakes(version: TableVersion, fields: readonly StreamField[]): boolean {
  return JSON.stringify(sorted(version.fields)) === JSON.stringify(sorted(fields));
}

/** The lockfile as written: keys sorted, two-space indent, one trailing newline. A rerun rewrites the same bytes. */
export function renderLockfile(lock: Lockfile): string {
  return `${JSON.stringify(sorted(Lockfile.parse(lock)), null, 2)}\n`;
}
