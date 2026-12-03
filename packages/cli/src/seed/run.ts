// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { KVNamespace } from "@cloudflare/workers-types";
import { uploadImageBytes, uploadStreamBytes } from "@pithy-sh/cloudflare/src/media/assetSeeder";
import type { AssetOwner } from "@pithy-sh/cloudflare/src/media/ownership";
import { composeDatabases, type MergedDatabases } from "@pithy-sh/core/src/data/databases";
import { createDatabase } from "@pithy-sh/core/src/data/db";
import { InternalError, ValidationError } from "@pithy-sh/core/src/error/pithyError";
import { TypedKv } from "@pithy-sh/core/src/kv/kv";
import { composeKv, type MergedKvNamespaces } from "@pithy-sh/core/src/kv/namespaces";
import { FEATURE_ENVIRONMENT, LOCAL_ENVIRONMENT } from "@pithy-sh/core/src/naming/environment";
import type { ResolvedSeedSet } from "@pithy-sh/core/src/seed/compose";
import type {
  D1SeedGroup,
  KvSeedGroup,
  LakehouseSeedGroup,
  MediaSeedItem,
  R2SeedItem,
  SeedArtifact,
} from "@pithy-sh/core/src/seed/seed";
import { collectSeededRows, type SeededRows } from "@pithy-sh/core/src/seed/seededRows";
import { seedD1Group } from "@pithy-sh/core/src/seed/writeD1";
import { seedKvGroup } from "@pithy-sh/core/src/seed/writeKv";
import { aggregateSecretRegistries } from "@pithy-sh/secrets/src/sharedSecretsStore";
import type { ZodType } from "zod";
import type { CliAuditEmit } from "../audit/cliAudit";
import type { CloudflareAccountSelection } from "../cloudflare/config";
import { accountWorkersSubdomain } from "../cloudflare/workersSubdomain";
import { type DevConfig, devConfigPath, readDevConfig } from "../feature/devConfig";
import { clearLocalLakehouse } from "../lakehouse/local";
import {
  previewReset,
  type ResetPreviewEntry,
  resetProject,
  resolveWorkerScopes,
  type WorkerScope,
} from "../migrations/run";
import { composeFor } from "../project/composeFor";
import { loadWorkerDomains } from "../project/config";
import { readAddressStanza, resolveWorkerAddress } from "../project/workerAddress";
import { type MintedThisRun, NOTHING_MINTED } from "../provision/mintedThisRun";
import { startStep } from "../terminal/progress";
import {
  type ImagesFactory,
  openSeedDriver,
  type R2SeedTarget,
  type RemoteD1Factory,
  type RemoteKvFactory,
  type RemoteR2Factory,
  type ResolvedStoreIds,
  resolveStoreIds,
  type SeedDriver,
  type StreamFactory,
} from "./drivers";
import { type LakehouseSeeder, lakehouseSeeder } from "./lakehouse";
import { type MediaFs, type MediaUploader, type SeedMediaResult, seedMediaItem } from "./media";
import { buildDryRunPlan, type SeedPlanMediaAction, type SeedPlanSet } from "./plan";
import { devSecretReader, readDevPreferences, seedHostOrigin, writeSeedArtifact } from "./prepare";
import { buildSeedPlan } from "./registry";
import { assertResetConfirmed, assertSeedConfirmed, assertSetAllowedForEnv } from "./safety";

/**
 * The orchestrator behind `pithy seed`: compose every capability's seed sets for one environment, pass
 * the layered env-safety gate, then write each set in order — D1 rows (encoded + validated through
 * Kysely with `CamelCasePlugin`), KV entries (validated through the store's `TypedKv`), R2 objects, and
 * media assets (uploaded, with the minted UUID recorded). Every write is idempotent and never
 * destructive: D1 is `INSERT OR IGNORE`, KV `put` is by-key, `once` media skips a recorded upload.
 *
 * The structure mirrors `migrations/run.ts`: one plan, a driver that resolves each backend to a live
 * handle (local Miniflare for `dev`, REST managers otherwise), and injectable factory seams so tests
 * substitute in-memory D1/KV, a fake minter, and a fake filesystem for the network and the disk.
 */

/** Options for {@link seedProject}. */
export interface SeedProjectOptions {
  /**
   * The project root — the parent of `apps/`, the owner of the `.wrangler/state` stores every Worker's
   * local backends live in, and the fallback base directory for a fixture's relative media paths.
   */
  projectDir: string;
  /**
   * The project this run seeds — the root `pithy.config.ts` `name`, resolved by `requireProjectName` and
   * never guessed (CLAUDE.md §Resource naming). Required, because a seed can mint Cloudflare Images and
   * Stream assets, and those two stores are account-flat: an asset is keyed by a Cloudflare-minted id, so
   * the ownership metadata this name goes into is the only thing that says which project created it.
   * Neither store has a local emulation either, so even a `dev` seed writes into the store production
   * shares. A run that cannot name its project must not upload.
   */
  project: string;
  /**
   * The Cloudflare account this project belongs to, from `projectCloudflareAccount(projectDir)` — or
   * `null` when the project names none.
   *
   * **This seam carried no account at all until #234**, which is why `seed/run.ts` could not pass one
   * to `openSeedDriver` even after that parameter existed: there was nothing to pass. A non-`dev` seed
   * writes rows into a real D1 and objects into a real R2, and Images/Stream have no local emulation at
   * all, so even a `dev` seed with a media fixture reaches an account. Which account that is was, until
   * now, whatever `<config>/cloudflare.json` happened to hold.
   */
  account: CloudflareAccountSelection | null;
  /** Narrow the fan-out to one Worker, by its name or its `apps/<dir>` basename. */
  worker?: string;
  /**
   * The Workers to seed, already resolved. Skips `apps/` discovery — for a caller that resolved the set
   * itself, and for tests, whose fixture Workers carry no importable `pithy.config.ts`.
   */
  workers?: WorkerScope[];
  /** Target environment. `dev` runs locally via Miniflare; other environments run over the REST managers. */
  env: string;
  /** Whether `example` sets are composed in (the project's `seed.includeExamples`; default off). */
  includeExamples?: boolean;
  /** Plan only: compute the write plan and read media sidecars, but perform no write and no upload. */
  dryRun?: boolean;
  /**
   * The `--redo` flag: fully reset the schema (every migration's `down`, then every `up`) before
   * seeding, instead of the ordinary non-destructive merge. **Destructive** — every row in every table
   * the migration registry owns is gone, hand-inserted data included, not just what a fixture wrote.
   * Because the schema comes back empty, the normal `INSERT OR IGNORE` / KV skip-if-exists writes just
   * work afterward. Gated by the same escalating confirmation as a plain seed — never weaker.
   */
  redo?: boolean;
  /**
   * The `--confirm-reset` phrase — the non-interactive unlock for a `--redo` schema reset on any non-`dev`
   * environment. Must equal `resetConfirmPhrase(env)` exactly. Stricter than `--yes` on purpose: a reset
   * destroys every row, so the flag that authorizes an additive seed must not also authorize a drop.
   */
  confirmReset?: string;
  /**
   * The `--destroy-retained` count: the exact rows in retained tables a `--redo` reset agrees to destroy. A
   * reset refuses while a retained table — the secrets vault, the email suppression list — holds rows,
   * unless this equals them (#588). Never implied by `--confirm-reset`: that phrase agrees to a reset, not
   * to losing credentials that exist nowhere else.
   */
  destroyRetained?: number;
  /** Interactive confirm seam for the reset phrase (an `@clack/prompts` text prompt). */
  promptReset?: () => Promise<string>;
  /** Audit emitter, so a schema reset is always recorded. Defaults to recording nothing. */
  audit?: CliAuditEmit;
  /** The `--yes` flag — required for any non-`dev` environment (safety layer 2). */
  yes?: boolean;
  /** Non-interactive mode (set by `--json` or CI): no prompt is shown; production needs the confirm flag. */
  json?: boolean;
  /** The `--confirm-production` phrase — the non-interactive unlock for a production seed. */
  confirmProduction?: string;
  /**
   * Environment names the project classifies as production beyond the built-in `production`/`prod`
   * (from `pithy.config.ts` `seed.productionEnvironments`). An env named here requires the hard confirm
   * phrase, not just `--yes`.
   */
  productionEnvironments?: readonly string[];
  /** Interactive confirm seam: prompt for the production phrase (an `@clack/prompts` text prompt). */
  prompt?: () => Promise<string>;
  /** Test seam: build the remote D1 for a binding instead of the default REST-backed client. */
  remoteD1?: RemoteD1Factory;
  /** Test seam: build the remote KV manager for a binding instead of the default REST-backed client. */
  remoteKv?: RemoteKvFactory;
  /** Test seam: build the remote R2 manager for a binding instead of the default REST-backed client. */
  remoteR2?: RemoteR2Factory;
  /** Test seam: build the (always-remote) Images manager instead of the default account client. */
  images?: ImagesFactory;
  /** Test seam: build the (always-remote) Stream manager instead of the default account client. */
  stream?: StreamFactory;
  /** Test seam: the filesystem media seeding reads bytes and writes the UUID sidecar through. */
  mediaFs?: MediaFs;
  /** Test seam: the byte uploader media seeding mints through, overriding the driver-built default. */
  mediaUploader?: MediaUploader;
  /** Seam: write one lakehouse seed group. Defaults to `@pithy-sh/lakehouse`'s writer, ingest and backfill, with the account. */
  lakehouse?: LakehouseSeeder;
  /**
   * Seam: empty the local lakehouse tables, which a `--redo` in `dev` does with the local D1. Defaults to
   * {@link clearLocalLakehouse}: through a running `pithy dev`'s service, or by removing `v3/basin/`.
   */
  clearLakehouse?: (projectDir: string) => Promise<unknown>;
  /**
   * Seam: read the developer's machine-local preferences, handed to every prepared set. Defaults to
   * `<pithy config dir>/<project>/dev.json` — `~/.config/pithy/<project>/dev.json` on POSIX. Read once per
   * run, so one hand-edited file cannot be observed in two states by two Workers of the same fan-out.
   */
  preferences?: () => Promise<unknown>;
  /**
   * Seam: resolve a secret for a prepared set. Defaults to the project's dev secrets file at
   * `<config>/<project>/secrets.jsonc` — the one place a dev value is *stated*, whatever backend the
   * registry gives it (#176). Passing this replaces the reader wholesale, so a test that supplies a
   * value here proves nothing about where a real run finds one.
   */
  secret?: (name: string) => Promise<string | undefined>;
  /**
   * **What the run that called this just minted (#660).** Handed to every prepared set as
   * `context.mintedThisRun`, unchanged.
   *
   * `provisionEnvironment` passes its own record: it creates a value for each mintable
   * `cf-secrets-store` secret, writes it into the account's write-only store, and then migrates and
   * seeds in the same process — so this is the one arrangement in which a fixture can seal something
   * under a value nothing will ever be able to read back.
   *
   * **Omitted everywhere else, which is most callers.** `pithy seed` mints nothing, so it offers
   * nothing; the default is the empty channel, and every set is handed `undefined` for every name. That
   * is an answer, not a failure — see {@link NOTHING_MINTED}.
   */
  mintedThisRun?: MintedThisRun;
  /** Seam: write a prepared set's artifact. Defaults to the project's gitignored `logs/`. */
  writeArtifact?: (artifact: SeedArtifact) => Promise<void>;
  /**
   * The `--host` flag: the host a prepared set's origin is built from, overriding whatever the run would
   * resolve — `preview.example.com`, or a full `https://` origin. In any environment; a bare host takes the
   * environment's scheme (`http` in `dev`, `https` elsewhere). Checked before anything is written (#643).
   */
  host?: string;
  /**
   * Seam: look up the account's `workers.dev` subdomain, which is how a feature environment's origin is derived
   * (#643). Defaults to `accountWorkersSubdomain(account)`. Asked at most once a run, and only when a prepared set
   * on a feature environment is handed an origin and `host` named none.
   */
  workersSubdomain?: () => Promise<string | null>;
}

/** One Worker's slice of a seed run: what its own capabilities' fixtures wrote, and what they didn't. */
export interface SeedWorkerReport {
  /** The Worker's name. */
  worker: string;
  /** The per-set outcome, in run order. */
  sets: SeedPlanSet[];
  /** Namespaced keys of sets present but disallowed for `env` — surfaced, never silently dropped. */
  skippedByEnv: string[];
  /**
   * Namespaced keys an earlier Worker in the fan-out already wrote **to the same store**. Workers share a
   * resource by declaring the same binding, so the same capability composed into two Workers usually
   * writes one fixture to one store — it runs once, and the Workers that skipped it say so rather than
   * double-counting. A binding the two Workers point at different resources is not that: the fixture runs
   * again there, and never appears here.
   */
  shared: string[];
}

/** The structured outcome of a seed run — the `--json` payload and the source of the human summary. */
export interface SeedRunReport {
  /** The command that produced the report. */
  command: "seed";
  /** The environment seeded. */
  env: string;
  /** Whether this was a dry run (nothing written). */
  dryRun: boolean;
  /** The per-Worker outcome, in fan-out order. */
  workers: SeedWorkerReport[];
  /**
   * Present only when `--redo` was passed: the databases whose schema was (a real run) or would be (a
   * dry run) fully reset — every migration rolled back, then reapplied — before seeding. One entry per
   * physical database, so one two Workers share is listed once.
   */
  reset?: ResetPreviewEntry[];
}

/** The slice of `CloudflareKVManager` the seed adapter bridges — a read (existence check) and a write. */
interface KvManagerSlice {
  get(key: string): Promise<string | null>;
  set(
    key: string,
    value: string,
    options: { expirationTtl?: number; metadata?: Record<string, unknown> },
  ): Promise<void>;
}

/**
 * Adapt a remote `CloudflareKVManager` to the `KVNamespace` surface `TypedKv` reads and writes through,
 * so both local and remote KV seed through the **same** validated `TypedKv` path. Seeding puts, and
 * reads once per entry for the non-destructive existence check, so `put` (→ `manager.set`) and `get`
 * (→ `manager.get`) are bridged; a list/delete would throw, which never happens here.
 */
function kvNamespaceFromManager(manager: KvManagerSlice): KVNamespace {
  return {
    get: (key: string) => manager.get(key),
    put: (key: string, value: string, options?: { expirationTtl?: number; metadata?: unknown }) =>
      manager.set(key, value, {
        ...(options?.expirationTtl !== undefined ? { expirationTtl: options.expirationTtl } : {}),
        ...(options?.metadata !== undefined ? { metadata: options.metadata as Record<string, unknown> } : {}),
      }),
  } as unknown as KVNamespace;
}

/**
 * Whether an R2 object already exists at `key` — used to keep the write non-destructive. Locally a
 * `head` answers directly; remotely a presigned range GET does (200/206 exist, 404 absent). An
 * ambiguous remote status surfaces as an error rather than risking an overwrite.
 */
async function r2ObjectExists(target: R2SeedTarget, key: string): Promise<boolean> {
  if (target.kind === "local") {
    return (await target.bucket.head(key)) !== null;
  }
  const url = await target.manager.createDownloadUrl(key);
  const response = await fetch(url, { method: "GET", headers: { range: "bytes=0-0" } });
  await response.body?.cancel().catch(() => {});
  if (response.status === 404) return false;
  if (response.ok || response.status === 206) return true;
  throw new InternalError({
    message: `Checking the R2 object "${key}" failed.`,
    detail: `Presigned existence GET for "${key}" returned ${response.status}.`,
  });
}

/**
 * Write one R2 object to its resolved target: a local Miniflare bucket, or a remote presigned S3 PUT.
 * Non-destructive: an object that already exists at the key is left untouched (R2's analog of D1's
 * `INSERT OR IGNORE`), so a re-run never overwrites data that shares a key.
 */
async function writeR2Object(target: R2SeedTarget, item: R2SeedItem): Promise<boolean> {
  if (await r2ObjectExists(target, item.key)) return false;

  if (target.kind === "local") {
    await target.bucket.put(item.key, item.body, {
      httpMetadata: { contentType: item.contentType },
      ...(item.metadata !== undefined ? { customMetadata: item.metadata } : {}),
    });
    return true;
  }

  // Remote R2 has no in-Worker binding: presign a one-hour PUT and upload the bytes. Custom metadata
  // is not carried by the presigned S3 PUT (a v1 caveat) — the object's content type and bytes land.
  const bytes = typeof item.body === "string" ? new TextEncoder().encode(item.body) : item.body;
  const url = await target.manager.createUploadUrl(item.key, item.contentType, bytes.byteLength);
  const response = await fetch(url, { method: "PUT", headers: { "content-type": item.contentType }, body: bytes });
  if (!response.ok) {
    throw new InternalError({
      message: `Seeding R2 object "${item.key}" failed.`,
      detail: `Presigned PUT for "${item.key}" returned ${response.status}.`,
    });
  }
  return true;
}

/**
 * The default media uploader: wrap the driver's Images/Stream managers with the seed byte helpers.
 *
 * `owner` is threaded through, not defaulted. Both helpers require it, and `withAssetOwnership` merges it
 * **over** the fixture's own metadata, so a fixture can never claim another project's assets.
 */
function driverUploader(driver: SeedDriver, owner: AssetOwner): MediaUploader {
  return {
    images: (bytes, metadata) => uploadImageBytes(driver.images(), bytes, { owner, metadata }),
    stream: async (bytes, metadata) => ({
      id: (await uploadStreamBytes(driver.stream(), bytes, { owner, metadata })).uid,
    }),
  };
}

/** Resolve a database's binding and merged tables, failing with an actionable error if it is undeclared. */
function databaseGroup(
  databases: MergedDatabases,
  database: string,
): { binding: string; items: Record<string, ZodType> } {
  const group = databases[database];
  if (!group) {
    throw new ValidationError({
      message: `Seed targets database "${database}", which no capability declares.`,
      action: `Declare "${database}" (binding and tables) in a capability, or fix the fixture's database name.`,
    });
  }
  return group;
}

/** Resolve a table's Zod schema from the merged databases, failing with an actionable error if absent. */
function tableSchema(items: Record<string, ZodType>, database: string, table: string): ZodType {
  const schema = items[table];
  if (!schema) {
    throw new ValidationError({
      message: `Seed targets table "${table}" in database "${database}", which no capability declares.`,
      action: `Declare "${table}" in the "${database}" database, or fix the fixture's table name.`,
    });
  }
  return schema;
}

/** Write a media item's optional D1 asset row, injecting the minted UUID as the row's `id` when unset. */
async function writeMediaRecord(
  worker: string,
  driver: SeedDriver,
  databases: MergedDatabases,
  record: NonNullable<MediaSeedItem["record"]>,
  id: string,
): Promise<void> {
  const group = databaseGroup(databases, record.database);
  const schema = tableSchema(group.items, record.database, record.table);
  startStep(`Seeding ${record.table} on ${group.binding} for ${worker}`);
  const db = createDatabase(driver.d1(group.binding), group.items);
  // Asset tables key on the media UUID: fill in `id` when the fixture row leaves it out.
  const row =
    record.row !== null && typeof record.row === "object" && !("id" in record.row)
      ? { ...(record.row as Record<string, unknown>), id }
      : record.row;
  await seedD1Group(db, { database: record.database, table: record.table, rows: [row] }, schema);
}

/** Read every media item's action from its sidecar (no upload) — the dry-run plan's media state source. */
async function resolveMediaStates(
  sets: readonly ResolvedSeedSet[],
  env: string,
  projectDir: string,
  fs: MediaFs | undefined,
): Promise<Map<MediaSeedItem, { action: SeedPlanMediaAction; id?: string }>> {
  const states = new Map<MediaSeedItem, { action: SeedPlanMediaAction; id?: string }>();
  for (const resolved of sets) {
    // Relative media paths resolve against the set's own module dir; the project root is the fallback.
    const baseDir = resolved.set.baseDir ?? projectDir;
    for (const item of resolved.set.media ?? []) {
      const result = await seedMediaItem(item, { env, baseDir, fs, dryRun: true });
      states.set(item, { action: result.action, ...(result.id !== undefined ? { id: result.id } : {}) });
    }
  }
  return states;
}

/**
 * Reject a media item the seeder cannot re-run idempotently: an `always` asset with a D1 `record`.
 * `always` mints a fresh UUID every run, so recording it would inject a new primary key each time and
 * grow the asset table without bound. A recorded asset must be `once` (stable, recorded UUID). Checked
 * before any write so a bad fixture never lands a partial run.
 */
function assertMediaRecordsSupported(sets: readonly ResolvedSeedSet[]): void {
  for (const resolved of sets) {
    for (const item of resolved.set.media ?? []) {
      if (item.mode === "always" && item.record) {
        throw new ValidationError({
          message: `Seed set "${resolved.set.name}" has an "always" media asset with a D1 record.`,
          action: 'Use mode "once" for a recorded asset, or drop `record` from the "always" asset.',
        });
      }
    }
  }
}

/** Convert a real media-seed result into its plan entry (store, mode, action, and the id when present). */
function mediaEntry(result: SeedMediaResult): SeedPlanSet["media"][number] {
  return {
    store: result.store,
    mode: result.mode,
    action: result.action,
    ...(result.id !== undefined ? { id: result.id } : {}),
  };
}

/** One Worker's composed fixtures, after the fan-out has removed the sets an earlier Worker covers. */
interface ComposedWorker {
  /** The Worker whose capabilities composed these sets. */
  worker: WorkerScope;
  /** The sets this Worker actually runs, in order. */
  sets: ResolvedSeedSet[];
  /** Namespaced keys of sets present but disallowed for the environment. */
  skippedByEnv: string[];
  /** Namespaced keys an earlier Worker in the fan-out already covers. */
  shared: string[];
}

/**
 * The stores one Worker's resolved set writes to, as a stable fingerprint: each D1 database, KV
 * namespace, and R2 bucket the fixture touches, resolved through that Worker's own `wrangler.jsonc` to
 * the identity the driver will persist under. Bindings are per-Worker, so the same fixture in two
 * Workers can land in two different databases; the fingerprint is what tells those two writes apart.
 * Images and Stream carry no store identity — they are account-global, so a media-only set fingerprints
 * empty and is genuinely written once.
 */
function storeFingerprint(
  resolved: ResolvedSeedSet,
  ids: ResolvedStoreIds,
  databases: () => MergedDatabases,
  namespaces: () => MergedKvNamespaces,
): string {
  const targets = new Set<string>();
  const addD1 = (database: string): void => {
    const binding = databases()[database]?.binding;
    if (binding) targets.add(`d1:${ids.d1.get(binding) ?? binding}`);
  };

  for (const group of resolved.set.d1 ?? []) addD1(group.database);
  for (const group of resolved.set.kv ?? []) {
    const binding = namespaces()[group.namespace]?.binding;
    if (binding) targets.add(`kv:${ids.kv.get(binding) ?? binding}`);
  }
  for (const item of resolved.set.r2 ?? []) targets.add(`r2:${ids.r2.get(item.binding) ?? item.binding}`);
  for (const item of resolved.set.media ?? []) if (item.record) addD1(item.record.database);

  return [...targets].sort().join("|");
}

/**
 * Compose every Worker's fixtures for one environment, deduped across the fan-out. A seed set's key is
 * `NNNN_<capability>_<name>` — the same capability composed into two Workers yields the same key and the
 * same rows. It does **not** guarantee the same destination: bindings are per-Worker, so two Workers can
 * point one binding at two different databases (a wiring `migrate` supports and migrates separately).
 * So a claim is (key, resolved stores), exactly as migrate groups by resolved database — the first
 * Worker to claim one runs it and the rest record it as shared: one write per store, and a report that
 * says so. Same key, different store, and the set runs again where it has not landed yet.
 */
async function composeFanOut(workers: WorkerScope[], env: string, includeExamples: boolean): Promise<ComposedWorker[]> {
  const claimed = new Set<string>();
  const composed: ComposedWorker[] = [];
  for (const worker of workers) {
    const { sets, skippedByEnv } = buildSeedPlan(worker.capabilities, { env, includeExamples });
    const own: ResolvedSeedSet[] = [];
    const shared: string[] = [];

    // Resolved lazily: a Worker with no fixtures reads no config, and a fixture with no D1/KV target
    // never composes the merged maps (a dry run over a half-wired project stays as forgiving as it was).
    const ids = sets.length > 0 ? await resolveStoreIds({ workerDir: worker.dir, env }) : emptyStoreIds();
    let databases: MergedDatabases | undefined;
    let namespaces: MergedKvNamespaces | undefined;

    for (const resolved of sets) {
      const claim = `${resolved.key} ${storeFingerprint(
        resolved,
        ids,
        () => (databases ??= composeDatabases(worker.capabilities)),
        () => (namespaces ??= composeKv(worker.capabilities)),
      )}`;
      if (claimed.has(claim)) {
        shared.push(resolved.key);
        continue;
      }
      claimed.add(claim);
      own.push(resolved);
    }
    composed.push({ worker, sets: own, skippedByEnv: [...skippedByEnv], shared });
  }
  return composed;
}

/** The store map for a Worker with nothing to seed — no config read, every lookup a miss. */
function emptyStoreIds(): ResolvedStoreIds {
  return { d1: new Map(), kv: new Map(), r2: new Map() };
}

/**
 * Seed every Worker for one environment — compose, gate, and write. There is no root Worker: fixtures
 * come from each Worker's own `pithy.config.ts` capabilities, so the run fans out over `apps/*` and
 * reports per Worker. Sets are deduped across the fan-out ({@link composeFanOut}), and each Worker's
 * backends resolve from its own `wrangler.jsonc` while the local Miniflare stores stay at the project
 * root — two Workers that declare one binding share one store.
 *
 * A `dryRun` composes the plan and reads each media sidecar to report the action, but touches no backend
 * and needs no credentials. A real run passes the escalating-confirmation gate, opens a driver per
 * Worker, and writes every set in order: per set the D1 groups (validated on encode), KV groups
 * (validated on put), R2 objects, and media assets (uploaded once or always, with the minted UUID
 * recorded). The env allowlist is re-asserted per set at write time, so a set can never reach a
 * disallowed environment.
 *
 * `redo` runs a full schema reset (every migration's `down`, then every `up` — {@link resetProject})
 * ahead of the write loop, gated by the exact same confirmation as any other seed. It is not a
 * per-fixture refresh: it destroys and recreates the whole schema the migration registry owns, so the
 * ordinary non-destructive writes that follow simply land fresh — no row-identity logic needed.
 */
export async function seedProject(options: SeedProjectOptions): Promise<SeedRunReport> {
  // A malformed `--host` is refused before anything is read or written, not at the first set that asks.
  if (options.host !== undefined) seedHostOrigin(options.host, options.env);
  const workers = await resolveWorkerScopes({
    projectDir: options.projectDir,
    env: options.env,
    ...(options.worker !== undefined ? { worker: options.worker } : {}),
    ...(options.workers !== undefined ? { workers: options.workers } : {}),
  });
  const composed = await composeFanOut(workers, options.env, options.includeExamples ?? false);

  // Fail fast, before any write and across the whole fan-out, on a media fixture the seeder cannot re-run.
  for (const entry of composed) assertMediaRecordsSupported(entry.sets);

  // The reset preview and the reset itself both fan out over exactly the Workers this run targets.
  // `project` rides along: a reset is the most destructive thing the CLI does, so it goes through the
  // same ownership claim `pithy migrate` does — a database another project owns is refused by name,
  // never rolled down. It is required here and non-empty by construction (`requireProjectName`), so it
  // is spread unconditionally; `previewReset` reads no backend and ignores it.
  const resetScope = {
    projectDir: options.projectDir,
    project: options.project,
    account: options.account,
    env: options.env,
    ...(options.worker !== undefined ? { worker: options.worker } : {}),
    ...(options.workers !== undefined ? { workers: options.workers } : {}),
    ...(options.destroyRetained !== undefined ? { destroyRetained: options.destroyRetained } : {}),
    ...(options.remoteD1 ? { remoteD1: options.remoteD1 } : {}),
  };

  if (options.dryRun) {
    const reports: SeedWorkerReport[] = [];
    for (const entry of composed) {
      const states = await resolveMediaStates(entry.sets, options.env, options.projectDir, options.mediaFs);
      const plan = buildDryRunPlan(
        options.env,
        entry.sets,
        (item) => states.get(item) ?? { action: item.mode === "always" ? "reupload" : "upload" },
      );
      reports.push({
        worker: entry.worker.name,
        sets: plan.sets,
        skippedByEnv: entry.skippedByEnv,
        shared: entry.shared,
      });
    }
    const reset = options.redo ? await previewReset(resetScope) : undefined;
    return {
      command: "seed",
      env: options.env,
      dryRun: true,
      workers: reports,
      ...(reset ? { reset } : {}),
    };
  }

  await assertSeedConfirmed({
    env: options.env,
    yes: options.yes ?? false,
    json: options.json ?? false,
    confirmProduction: options.confirmProduction,
    productionEnvironments: options.productionEnvironments,
    prompt: options.prompt,
  });

  let reset: ResetPreviewEntry[] | undefined;
  if (options.redo) {
    // A reset destroys every row in every table the registry owns, so it carries its own, stricter gate:
    // `--yes` authorizes an additive seed, never a drop (see `assertResetConfirmed`).
    await assertResetConfirmed({
      env: options.env,
      json: options.json ?? false,
      confirmReset: options.confirmReset,
      prompt: options.promptReset,
    });

    // The numbers reported are the registry's static migration counts — identical before and after a
    // successful reset, so one preview call serves both the report and (implicitly) the operation.
    reset = await previewReset(resetScope);

    const audit = options.audit ?? (async () => {});
    // Recorded *after* the drop, truthfully: `outcome` reflects what actually happened, never intent.
    // `critical` off dev — this is the most destructive thing the seeder can do.
    const auditEvent = {
      action: "seed/schema_reset" as const,
      severity: options.env === "dev" ? ("warning" as const) : ("critical" as const),
      resourceType: "schema" as const,
      resourceId: options.env,
      metadata: { databases: reset.map((entry) => entry.database) },
    };

    try {
      await resetProject(resetScope);
      // The local lakehouse is part of the same local wrangler state, under `v3/basin/` beside `v3/d1/`.
      if (options.env === LOCAL_ENVIRONMENT) await (options.clearLakehouse ?? clearLocalLakehouse)(options.projectDir);
    } catch (error) {
      await audit({ ...auditEvent, outcome: "failure" });
      throw error;
    }
    await audit({ ...auditEvent, outcome: "success" });
  }

  const prepareSeams = preparedRun(options, composed);
  const reports: SeedWorkerReport[] = [];
  for (const entry of composed) {
    reports.push({
      worker: entry.worker.name,
      sets: entry.sets.length > 0 ? await writeWorker(entry, options, prepareSeams) : [],
      skippedByEnv: entry.skippedByEnv,
      shared: entry.shared,
    });
  }

  return {
    command: "seed",
    env: options.env,
    dryRun: false,
    workers: reports,
    ...(reset ? { reset } : {}),
  };
}

/** The machine-side seams a prepared set runs against, resolved once per run and shared by the fan-out. */
interface PreparedRun {
  /** The developer's preferences, read lazily and at most once — no prepared set, no filesystem read. */
  preferences: () => Promise<unknown>;
  /**
   * One Worker's origin in this run's environment. `--host` when it names one. In `dev`, the pinned local
   * origin from this checkout's `.dev.config.json`, `null` for a Worker the allocation does not name. Anywhere
   * else, the Worker's address through `resolveWorkerAddress` — declared for a declared environment, the
   * derived `workers.dev` origin for a feature (#643) — and `null` only when it has none. Per Worker, unlike
   * everything else here, because an address is: two Workers of one fan-out answer in two places.
   */
  origin: (worker: WorkerScope) => Promise<string | null>;
  /** Resolve a secret by name. */
  secret: (name: string) => Promise<string | undefined>;
  /** What the calling run minted — the empty channel unless it said otherwise (#660). */
  mintedThisRun: MintedThisRun;
  /** The rows this run declares, per table, across the whole fan-out. */
  seeded: SeededRows;
  /** Write one artifact. */
  writeArtifact: (artifact: SeedArtifact) => Promise<void>;
}

/** Bind the prepared-set seams to this run, defaulting each to the real machine. */
function preparedRun(options: SeedProjectOptions, composed: readonly ComposedWorker[]): PreparedRun {
  const read = options.preferences ?? (() => readDevPreferences(options.project));
  // Memoized, so two Workers in one fan-out cannot observe one hand-edited file in two states — and so a
  // run with no prepared set never reads it at all.
  let pending: Promise<unknown> | undefined;
  // `.dev.config.json` is one file for the whole checkout, so it follows the same rule for the same reason.
  // Lazy too: a run with no prepared set never opens it.
  let dev: Promise<DevConfig | null> | undefined;
  // `--host` wins everywhere, and was already checked at the top of the run.
  const host = options.host !== undefined ? seedHostOrigin(options.host, options.env) : null;
  // One lookup a run, and none at all unless a feature's set is actually handed an origin.
  let subdomain: Promise<string | null> | undefined;
  const lookupSubdomain = (): Promise<string | null> =>
    (subdomain ??= (options.workersSubdomain ?? accountWorkersSubdomain(options.account))());
  const addresses = new Map<string, Promise<string | null>>();
  const deployedOrigin = async (worker: WorkerScope): Promise<string | null> => {
    const stanza = await readAddressStanza(worker.dir, options.env);
    // A feature has no `domains` key to declare, so its config is not loaded for one.
    const domains =
      options.env === FEATURE_ENVIRONMENT
        ? undefined
        : // Composed for this environment, through the one primitive, as `pithy doctor` reads the same answer.
          // The `catch` is the load's alone: a refused declaration stops the seed rather than seeding
          // against an address the adopter did not declare (#665).
          await composeFor(options.env, async (load) => load(worker.dir))
            .catch(() => undefined)
            .then((config) => (config === undefined ? undefined : loadWorkerDomains(config)));
    const address = resolveWorkerAddress({
      environment: options.env,
      domains,
      stanza,
      ...(options.env === FEATURE_ENVIRONMENT ? { subdomain: await lookupSubdomain() } : {}),
    });
    return address?.url ?? null;
  };
  return {
    preferences: () => (pending ??= read()),
    // Read back, never recomposed. `buildDevConfig` mints `http://localhost:<port>` in exactly one place;
    // composing it a second time here is a second rule, and two rules drift.
    origin: async (worker) => {
      if (host !== null) return host;
      // Off `dev`, the Worker's address through the one resolver — never an invented localhost URL, which
      // would be a fixture pointing at nothing. Memoized per Worker so every set of a run sees one answer.
      if (options.env !== LOCAL_ENVIRONMENT) {
        let address = addresses.get(worker.name);
        if (address === undefined) {
          address = deployedOrigin(worker);
          addresses.set(worker.name, address);
        }
        return address;
      }
      // A corrupt or stale config answers `null` rather than failing the run, exactly as `scanPinnedBlocks`
      // treats the same file. Seeding does not depend on this file: `@pithy-sh/auth`'s dev-session set ships
      // by default, so almost every project has a prepared set, and a hand-edited trailing comma would
      // otherwise abort `pithy seed` mid fan-out — after earlier Workers' rows had already landed — over a
      // value most sets never read. Nothing is hidden by that: `pithy dev` genuinely cannot allocate ports
      // without this file and still refuses loudly, and `null` is already the documented answer a set that
      // needs an origin refuses on.
      dev ??= readDevConfig(devConfigPath(options.projectDir)).catch(() => null);
      const config = await dev;
      // Keyed on the name `buildDevConfig` wrote and `pithy worker list` reads back.
      return config?.workers[worker.name]?.origin ?? null;
    },
    // One inventory for the whole run, not one per Worker: a set deduped onto another Worker still writes
    // its rows, so a prepared set must be able to see them wherever the fan-out put them.
    seeded: collectSeededRows(composed.flatMap((entry) => entry.sets.map((resolved) => resolved.set))),
    // The run's environment, not a claim about it: `devSecretReader` refuses to resolve anything unless
    // this says `dev` (#159). The rule is inside the reader — this only tells it where the rows are going.
    // A feature gets that refusal too (#643): its secrets live only in its own Cloudflare stores, which the
    // CLI can write and never read, and no set that composes into a feature asks for one.
    //
    // The registry is the whole fan-out's, in one `aggregateSecretRegistries` call, because the seam is
    // the run's and not one Worker's: a set deduped onto another Worker must resolve the same secret it
    // would have resolved on its own. That is also the exact call each Worker makes at composition, so
    // two Workers that declare one name incompatibly fail here saying so, rather than resolving to
    // whichever Worker happened to be first — and the dev secrets file has one value per name anyway, so
    // there is no answer to hand them.
    secret:
      options.secret ??
      devSecretReader({
        project: options.project,
        env: options.env,
        registry: aggregateSecretRegistries(composed.flatMap((entry) => entry.worker.capabilities)),
      }),
    // Never a default that reads anything: a run that minted nothing offers nothing, and the empty
    // channel is the honest answer for every caller but a provisioning run.
    mintedThisRun: options.mintedThisRun ?? NOTHING_MINTED,
    writeArtifact:
      options.writeArtifact ??
      (async (artifact) => {
        await writeSeedArtifact(options.projectDir, artifact);
      }),
  };
}

/**
 * Write one Worker's sets. The driver resolves that Worker's own bindings from its own `wrangler.jsonc`,
 * while local persistence stays at the project root, so Workers sharing a binding write to one store.
 * Opened only when the Worker has something to write — a Worker with no fixtures never builds a
 * Miniflare instance and never reaches for credentials.
 */
async function writeWorker(
  entry: ComposedWorker,
  options: SeedProjectOptions,
  prepared: PreparedRun,
): Promise<SeedPlanSet[]> {
  const driver = await openSeedDriver({
    workerDir: entry.worker.dir,
    persistRoot: options.projectDir,
    env: options.env,
    account: options.account,
    remoteD1: options.remoteD1,
    remoteKv: options.remoteKv,
    remoteR2: options.remoteR2,
    images: options.images,
    stream: options.stream,
    productionEnvironments: options.productionEnvironments,
  });
  const writeLakehouse =
    options.lakehouse ??
    lakehouseSeeder({ projectDir: options.projectDir, env: options.env, account: options.account });
  try {
    const databases = composeDatabases(entry.worker.capabilities);
    const namespaces = composeKv(entry.worker.capabilities);
    const uploader = options.mediaUploader ?? driverUploader(driver, { project: options.project, env: options.env });
    const reportSets: SeedPlanSet[] = [];
    // Named in every step: a set deduped across Workers is written through this one, and the report says so.
    const worker = entry.worker.name;

    for (const resolved of entry.sets) {
      // Safety layer 1, re-asserted at the write site: a set can never land in a disallowed env.
      assertSetAllowedForEnv(resolved.set, options.env);
      const lakehouseWrites: NonNullable<SeedPlanSet["lakehouse"]> = [];
      const setReport: SeedPlanSet = {
        name: resolved.key,
        d1: [],
        kv: [],
        r2: [],
        media: [],
        ...(resolved.set.lakehouse === undefined ? {} : { lakehouse: lakehouseWrites }),
      };

      // Late-bound fixtures, computed against this run before anything of this set is written. The groups
      // it returns go through the identical validated path below — a prepared row is not a privileged row.
      const preparation = resolved.set.prepare
        ? await resolved.set.prepare({
            env: options.env,
            project: options.project,
            // The Worker this set is written through: its driver holds the rows and its bindings serve them,
            // so its address is the only coherent one to hand a fixture. A set deduped across Workers that
            // share a store is written once, and the writer is the honest answer — it is the Worker whose
            // report lists the set, the others having recorded it in `shared`.
            origin: await prepared.origin(entry.worker),
            secret: prepared.secret,
            // A bare lookup closed over the run's record, so a set holds no way to add to it — and a
            // name this run did not mint answers `undefined` here whatever the environment, which is
            // what keeps #159's rule about `secret` above exactly where it was (#660).
            mintedThisRun: (name) => prepared.mintedThisRun.get(name),
            preferences: await prepared.preferences(),
            seeded: prepared.seeded,
          })
        : undefined;
      const d1Groups: readonly D1SeedGroup[] = [...(resolved.set.d1 ?? []), ...(preparation?.d1 ?? [])];
      const kvGroups: readonly KvSeedGroup[] = [...(resolved.set.kv ?? []), ...(preparation?.kv ?? [])];

      for (const group of d1Groups) {
        const dbGroup = databaseGroup(databases, group.database);
        const schema = tableSchema(dbGroup.items, group.database, group.table);
        const db = createDatabase(driver.d1(dbGroup.binding), dbGroup.items);
        startStep(`Seeding ${group.table} on ${dbGroup.binding} for ${worker}`);
        const result = await seedD1Group(db, group, schema);
        setReport.d1.push({
          database: group.database,
          table: result.table,
          rows: result.rows,
          written: result.written,
        });
      }

      for (const group of kvGroups) {
        const nsGroup = namespaces[group.namespace];
        if (!nsGroup) {
          throw new ValidationError({
            message: `Seed targets KV namespace "${group.namespace}", which no capability declares.`,
            action: `Declare "${group.namespace}" in a capability, or fix the fixture's namespace name.`,
          });
        }
        const spec = nsGroup.items[group.store];
        if (!spec) {
          throw new ValidationError({
            message: `Seed targets KV store "${group.store}" in "${group.namespace}", which no capability declares.`,
            action: `Declare the "${group.store}" store, or fix the fixture's store name.`,
          });
        }
        const target = driver.kv(nsGroup.binding);
        const namespace = target.kind === "local" ? target.namespace : kvNamespaceFromManager(target.manager);
        const store = new TypedKv(namespace, spec);
        startStep(`Seeding ${group.store} on ${nsGroup.binding} for ${worker}`);
        const result = await seedKvGroup(store, group, spec);
        setReport.kv.push({
          namespace: group.namespace,
          store: result.store,
          entries: result.entries,
          written: result.written,
        });
      }

      for (const item of resolved.set.r2 ?? []) {
        startStep(`Seeding ${item.key} on ${item.binding} for ${worker}`);
        const written = await writeR2Object(driver.r2(item.binding), item);
        setReport.r2.push({ binding: item.binding, key: item.key, written });
      }

      for (const group of resolved.set.lakehouse ?? ([] as readonly LakehouseSeedGroup[])) {
        startStep(`Seeding ${group.lakehouse}.${group.table} for ${worker}`);
        lakehouseWrites.push(await writeLakehouse(entry.worker.capabilities, group));
      }

      // Relative media paths resolve against the set's own module dir; the project root is the fallback.
      const mediaBaseDir = resolved.set.baseDir ?? options.projectDir;
      for (const item of resolved.set.media ?? []) {
        startStep(`Seeding ${item.file} on ${item.store} for ${worker}`);
        const result = await seedMediaItem(item, {
          env: options.env,
          baseDir: mediaBaseDir,
          uploader,
          fs: options.mediaFs,
        });
        if (item.record && result.id !== undefined)
          await writeMediaRecord(worker, driver, databases, item.record, result.id);
        setReport.media.push(mediaEntry(result));
      }

      // Last, and only now: a run artifact describes rows that have landed. Written before the writes, a
      // failed seed would leave behind a file promising a session that does not exist.
      for (const artifact of preparation?.artifacts ?? []) await prepared.writeArtifact(artifact);

      reportSets.push(setReport);
    }

    return reportSets;
  } finally {
    await writeLakehouse.close?.();
    await driver.dispose();
  }
}
