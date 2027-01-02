// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { rm } from "node:fs/promises";
import type { Capability } from "@pithy-sh/core/src/capability/capability";
import { type Caller, callerOf, commandName, rerunRemedy } from "@pithy-sh/core/src/cli/command";
import { ValidationError } from "@pithy-sh/core/src/error/pithyError";
import { FEATURE_ENVIRONMENT } from "@pithy-sh/core/src/naming/environment";
import {
  canonicalIssue,
  type FeatureIdentity,
  type FeatureResourceKind,
  featureResourceName,
} from "@pithy-sh/core/src/naming/feature";
import { featureScope, featureWorkerScriptNames } from "@pithy-sh/core/src/naming/provisionScope";
import type { SecretDispatcher, SecretProbe } from "@pithy-sh/secrets/src/cli/dispatch";
import { partialWriteReport } from "@pithy-sh/secrets/src/cli/partialWrite";
import {
  fieldKeysSecretName,
  masterKeySecretName,
  type SecretsProvisioner,
} from "@pithy-sh/secrets/src/provision/provisionSecrets";
import type { SecretRegistry } from "@pithy-sh/secrets/src/registry";
import type { CliAuditEmit } from "../audit/cliAudit";
import { takesSharedHostName } from "../capabilities/hostRegistry";
import { managerMintedSecrets, mintDeclaredSecrets, storeSecretMinter } from "../capabilities/mintSecrets";
import { unhostableAppJobs } from "../project/appWorkflows";
import { type KitDeployReport, summarizeKitDeploy } from "../project/deployKit";
import { readOwnBindings } from "../project/workerManifest";
import {
  type BackendRunner,
  defaultResolveWorkers,
  type ProvisionProgress,
  type ProvisionReport,
  type ProvisionWorker,
  provisionEnvironment,
  provisionWorkerNames,
} from "../provision/environment";
import { mintedThisRun } from "../provision/mintedThisRun";
import {
  AUDIT_RESOURCE_TYPE,
  type FeatureIndexes,
  type FeatureRepos,
  ProvisionAuditActions,
  type ResourceProvisioners,
  type TeardownKind,
  type WorkerScripts,
  type WorkflowDefinitions,
} from "../provision/resources";
import { secretsStoreBindings, workerSecretRegistry } from "../provision/secretBindings";
import type { SecretsStore } from "../provision/store";
import { bindFeatureHosts } from "../provision/wranglerEnv";
import { provisionableBindings } from "./bindings";
import {
  assertNoFeatureHostCollision,
  everyFeatureIndex,
  featureHostCapabilities,
  featureHostScripts,
  featureIndexesFor,
  hostedWorkflowEntries,
} from "./hosts";
import {
  emptyManifest,
  type FeatureManifest,
  type FeatureResource,
  type FeatureScript,
  manifestPath,
  readManifest,
  writeManifest,
} from "./manifest";
import { ownedBindingsOf } from "./ownedBindings";
import { assertFeatureLimitersMap, assertNoDeclaredFeatureIds, readWorkerRatelimits } from "./ratelimits";
import { assertFeatureSlugFitsSources } from "./slugBudget";

/**
 * `pithy provision --feature` — one branch's ephemeral Cloudflare environment.
 *
 * The work is `provisionEnvironment`'s, unchanged for every environment a project has. What is a
 * feature's own, and lives here, is the two things a *deployed* environment has no equivalent of: the
 * branch-derived naming ({@link featureScope}, with no environment segment because a feature *is* an
 * environment), and the manifest that lets `destroy` delete exactly what was created and nothing else.
 *
 * `destroy` reverses it: delete the manifest's Worker scripts and resources, then reconcile by recomputing
 * each expected name, so a partial-failed provision — or a feature provisioned before scripts were
 * recorded — still loses everything named for it. Not a `<script>-feature` Worker such a feature may
 * also have deployed: that name carries no feature identity, and every branch shared it.
 */

/**
 * Whether a manifest entry is one **this** feature could have created.
 *
 * The manifest is a file in the worktree, so it is repository content, not a trusted record: a branch can
 * carry a crafted `.pithy-feature.json` (git-ignored stops an accidental commit, not `git add -f`, and does
 * nothing for an already-tracked file on a fetched branch). Deleting an id straight out of it would make the
 * file an unauthenticated "delete this resource" instruction — and `destroy` runs headlessly in CI, with a
 * live token, against a branch that may have come from anyone.
 *
 * So an entry is honored only when its recorded name is exactly the name `provision` would have generated
 * for that binding and kind under this identity. The check needs nothing from the file but the entry's own
 * `binding`/`kind`, so a legitimate record still validates even after its capability is removed from config.
 * The name is all the file is trusted for: the id deleted is the one the account answers for that name, never
 * the id the entry states, so a feature's own name paired with production's id reaches nothing.
 */
function isOwnedByFeature(identity: FeatureIdentity, resource: FeatureResource): boolean {
  return resource.name === featureResourceName(identity, resource.binding, resource.kind, resource.owner);
}

/**
 * The same rule for a recorded Worker script: honored only when its name is one this feature could
 * have deployed that Worker under, recomputed from the entry's own two names. An entry naming
 * `acme-prod-api` beside `app: "api"` is a crafted instruction to delete production, and is ignored.
 */
function isScriptOwnedByFeature(identity: FeatureIdentity, script: FeatureScript): boolean {
  return featureWorkerScriptNames(identity, script).includes(script.name);
}

/**
 * Reject a manifest whose header names a different feature. The per-entry name check below is the real
 * control, but a mismatched header means the file was authored for something else entirely — failing loudly
 * beats silently ignoring every entry, which would look like a successful teardown that removed nothing.
 */
function assertManifestBelongs(identity: FeatureIdentity, manifest: FeatureManifest | null, dir: string): void {
  if (!manifest) return;
  if (
    manifest.project === identity.project &&
    canonicalIssue(manifest.issue) === canonicalIssue(identity.issue) &&
    manifest.slug === identity.slug
  ) {
    return;
  }
  // **It names the feature the file belongs to, and never advises deleting it.** The file is the only record
  // of what *that* feature provisioned, so it is somebody's teardown instructions; the run that cannot use them
  // says whose they are.
  throw new ValidationError({
    message: `The feature manifest in ${dir} belongs to ${manifest.project}-f${manifest.issue}-${manifest.slug}, not to ${identity.project}-f${identity.issue}-${identity.slug}.`,
    action: `Tear that feature down from its own worktree, or pass --branch feature/${canonicalIssue(manifest.issue)}-${manifest.slug} to tear it down from here. The file is the only record of what it provisioned, so keep it until it has been.`,
    detail: `manifest header ${manifest.project}/${manifest.issue}/${manifest.slug} against identity ${identity.project}/${identity.issue}/${identity.slug}`,
  });
}

/** Options for {@link provisionFeature}. */
export interface ProvisionFeatureOptions {
  /** The worktree root — where `apps/` and the manifest live. */
  projectDir: string;
  /** Every capability the feature spans — the union of its Workers' own configs. */
  capabilities: Capability[];
  /** The feature identity — project/issue/slug — for the resource-naming convention. */
  identity: FeatureIdentity;
  /** The provisioners to use (`cloudflareProvisioners` over live CF clients in a real run). */
  provisioners: ResourceProvisioners;
  /**
   * Whether the project declares that it administers itself — forwarded verbatim, and required here for
   * the reason it is required one layer down: it is the root config's sentence, and only the caller that
   * loaded that file has read it.
   *
   * **A feature environment is where this matters most.** Its stanza is generated on every run, so an
   * entry added by hand does not survive the next `pithy provision --feature`, and its script name is
   * composed from the branch rather than typed.
   */
  administersItself: boolean;
  /** Migration runner seam (default: `migrateProject`). */
  migrate?: BackendRunner;
  /** Seed runner seam (default: `seedProject`). */
  seed?: BackendRunner;
  /**
   * Look up the account's `workers.dev` subdomain (`accountWorkersSubdomain` in a real run). A feature Worker
   * answers on `https://<script>.<subdomain>.workers.dev`, and this is how its stanza is stamped with that
   * address. Omitted, no address is stamped and the feature resolves to the local placeholder.
   */
  workersSubdomain?: () => Promise<string | null>;
  /** Worker-resolution seam (default: the real `apps/` resolver), so tests fix the worker set. */
  resolveWorkers?: (projectDir: string) => Promise<ProvisionWorker[]>;
  /** Where each step is narrated as it happens. Forwarded verbatim; omitted means a silent run. */
  onProgress?: ProvisionProgress;
  /**
   * The account's Secrets Store, when one is reachable. Given it, the feature's Workers get their
   * `secrets_store_secrets` stanza, and every mintable store secret is created in the feature's own entry. Without
   * it the feature is provisioned exactly as it was before, and the omission is visible in the report.
   */
  store?: SecretsStore;
  /** Audit emitter. Defaults to recording nothing, so a caller without audit wiring still works. */
  audit?: CliAuditEmit;
  /**
   * **The feature's master key, created by the CLI with its own credentials** — `CloudflareSecretsProvisioner`
   * handed this feature, in a real run, creating the feature's own key entry only if absent. Called only when the
   * feature composes the secrets capability, and before anything binds the key. The feature's `SECRETS` database and
   * its migration are the generic provisioning's; its manager is one of the kit hosts {@link deployHosts} deploys.
   *
   * **No token.** A feature's manager holds no Cloudflare API token and rotates nothing, so branch code never holds
   * write access to the account's one Secrets Store, where production's master key lives. Nothing here mints one.
   */
  secrets?: Pick<SecretsProvisioner, "ensureMasterKey" | "ensureFieldKeys">;
  /**
   * **The feature's own secrets manager, as a dispatcher** — `WorkflowSecretDispatcher` bound to this
   * feature, in a real run. Once the manager is deployed, every mintable `d1` secret is created through it by
   * `mintDeclaredSecrets`, exactly as `pithy secrets provision` creates a declared environment's: probed first,
   * written with `create`, never over a value that is there. Omitted, the `d1` secrets stay pending.
   */
  managers?: SecretDispatcher & SecretProbe;
  /**
   * **The indexes a feature creates for its hosts** — `CloudflareVectorProvisioner`'s own `ensureIndex`
   * and `ensureMetadataIndexes`, in a real run. Omitted, none are created and no app Worker is bound to one.
   */
  indexes?: FeatureIndexes;
  /**
   * **Stand up every kit host the feature composes** — `deployKitWorkers` handed this feature, in a real
   * run: the resolver and the gated deploy a declared environment's hosts go through. Called once the feature's
   * configs are written and migrated. Omitted, no host is deployed and no app Worker is bound to one.
   */
  deployHosts?: () => Promise<KitDeployReport>;
  /**
   * The caller's own `pithy provision --feature`, which a refusal naming the run again is built from, so it
   * carries every flag the caller gave. Absent, {@link featureProvisionCallerOf}.
   */
  caller?: Caller<"provision">;
}

/**
 * **Refuse a branch whose app declares a job nothing can host, naming the job and the fix.**
 *
 * One sentence for every unhostable job across every Worker on the branch, rather than the first one a writer
 * happened to reach: an adopter who added two classless jobs fixes both in one pass.
 */
function assertAppWorkflowsHostable(workers: readonly ProvisionWorker[]): void {
  const faults = workers.flatMap((worker) => {
    const app = worker.config?.app;
    return app ? unhostableAppJobs(app).map((job) => ({ worker: worker.name, job })) : [];
  });
  if (faults.length === 0) return;
  const jobs = faults.map((fault) => fault.job).join(", ");
  throw new ValidationError({
    message: `This branch declares a Workflow nothing can run: ${jobs}.`,
    action: `Give each job a className naming the WorkflowEntrypoint subclass your Worker's main exports, in that Worker's pithy.config.ts. ${commandName("worker sync")} refuses the same declaration.`,
    detail: faults.map((fault) => `${fault.worker}: ${fault.job} declares no className`).join("; "),
  });
}

/**
 * Provision (or resume provisioning) a feature's Cloudflare environment, recording every resource in the
 * per-feature manifest **after each step** so an interrupted run resumes cleanly and `destroy` knows
 * exactly what to remove. Idempotent; safe to re-run.
 *
 * **There is no `env` argument, and that is the fix rather than an omission.** With the environment as a
 * separate parameter, `<project>-f<issue>-<slug>-db` could be composed and written into the `staging`
 * stanza of a checked-in `wrangler.jsonc`, then migrated against. The scope carries both halves, so the
 * combination cannot be expressed. A declared environment is `pithy provision --env`'s job.
 *
 * **The report carries no `command` of its own**. The command's name belongs to the command:
 * `pithy provision` stamps `"provision"` on what it prints, and a second name stamped here would be a
 * caller's own field silently overwritten by a spread.
 */
/**
 * **`pithy provision --feature` as a run with no command line behind it names itself** — a test, or a caller
 * that drives {@link provisionFeature} directly. The command passes its own parsed arguments instead.
 */
export function featureProvisionCallerOf(): Caller<"provision"> {
  return callerOf("provision", { feature: true });
}

/**
 * The refusal for a feature whose kit hosts did not all deploy: what failed, and the caller's own run to repeat once
 * it is fixed — every flag it was given, `--json` among them.
 */
export function featureHostsRefusal(
  reasons: readonly string[],
  feature: string,
  caller: Caller<"provision"> = featureProvisionCallerOf(),
): ValidationError {
  const again = rerunRemedy(caller, { flags: { "--feature": true } });
  return new ValidationError({
    message: "Not every kit Worker this feature composes deployed, so the feature cannot run.",
    action: `${reasons.join(" ")} Fix it, then ${again.say((line) => `run ${line} again`)}.`,
    detail: `feature ${feature}: ${reasons.join("; ")}`,
  });
}

export async function provisionFeature(options: ProvisionFeatureOptions): Promise<ProvisionReport> {
  const path = manifestPath(options.projectDir);
  const scope = featureScope(options.identity);
  // Resolved once, here, so the collision refusal below and the run itself read one Worker set.
  const workers = await (options.resolveWorkers
    ? options.resolveWorkers(options.projectDir)
    : defaultResolveWorkers(options.projectDir, scope.stanza));
  // Before anything is created: a slug too long for any name this feature composes. Names are never
  // truncated, so the branch is refused here, with the project's maximum, rather than one name at a time later.
  await assertFeatureSlugFitsSources(options.identity, {
    capabilities: options.capabilities,
    workers: workers.map(provisionWorkerNames),
    owned: ownedBindingsOf(workers),
    hostOwners: workers,
    projectDir: options.projectDir,
  });
  // Before anything is created: an app Worker that would deploy under a kit host's name.
  assertNoFeatureHostCollision(options.identity, workers.map(provisionWorkerNames), (spec) =>
    takesSharedHostName(spec, workers),
  );
  // Before anything is created: a job the app declares with no class to run it. The stanza writer
  // refuses it too — `planAppWorkflows` cannot name a Workflow with no `className`, exactly as `pithy worker
  // sync` cannot — but that writer runs after every resource and store entry, so a refusal there would leave the
  // feature on the account and every re-run refusing in the same place. Asked here, beside the slug budget, for the
  // same reason that one is: a refusal that costs nothing is worth making before a run costs something.
  assertAppWorkflowsHostable(workers);

  // **The feature's rate-limit namespaces, checked before anything is created.** Every Worker's tracked
  // config is read, so a declared id in the feature range is refused wherever it is, and every limiter the feature
  // binds must map to its fixed feature namespace — the one every feature binds for it, see `./ratelimits`.
  const store = options.store;
  const ratelimits = await Promise.all(workers.map(readWorkerRatelimits));
  assertNoDeclaredFeatureIds(ratelimits);
  assertFeatureLimitersMap(ratelimits);

  // **The feature's master key, the one secret the CLI writes into the account for it.** A feature has its
  // own `SECRETS` database and its own manager, and the manager seals every `d1` secret under whatever key the
  // store holds, once deployed. So the key is created only if absent, and a run that fails anywhere after it
  // exists is finished by the next one: there is no "the run that created the key" for correctness to hang on.
  // No token is minted: a feature's manager holds none.
  //
  // Before `provisionEnvironment`, because its secret bindings bind the key only once it exists.
  const registry = workerSecretRegistry(options.capabilities);
  const composesSecrets = featureHostCapabilities(options.capabilities).includes("secrets");
  if (store && options.secrets && composesSecrets) {
    await options.secrets.ensureMasterKey(FEATURE_ENVIRONMENT);
    // And its own field key, which its app Workers with an encrypted field bind beside it.
    await options.secrets.ensureFieldKeys(FEATURE_ENVIRONMENT);
  }

  // **One record per run, filled by the minter below and read by the seed step.** A feature is
  // provisioned and seeded in one process, and a `cf-secrets-store` value is readable for exactly the
  // stretch between those two — the store is write-only from the CLI.
  const minted = mintedThisRun();

  const report = await provisionEnvironment({
    projectDir: options.projectDir,
    scope,
    capabilities: options.capabilities,
    provisioners: options.provisioners,
    // A feature environment is created empty; without fixtures there is nothing in it to check.
    seedData: true,
    administersItself: options.administersItself,
    record: {
      load: async () => {
        const existing = await readManifest(path);
        assertManifestBelongs(options.identity, existing, options.projectDir);
        // Carry forward only entries this feature could have created. Keeping a foreign one would
        // re-persist it under a freshly-written, legitimate-looking header — laundering it into what
        // `destroy` later deletes.
        return {
          resources: (existing?.resources ?? []).filter((resource) => isOwnedByFeature(options.identity, resource)),
          scripts: (existing?.scripts ?? []).filter((script) => isScriptOwnedByFeature(options.identity, script)),
        };
      },
      save: async ({ resources, scripts }) => {
        const manifest: FeatureManifest = {
          ...emptyManifest({ ...options.identity, env: FEATURE_ENVIRONMENT }),
          resources,
          scripts,
        };
        await writeManifest(path, manifest);
      },
    },
    ...(options.migrate !== undefined ? { migrate: options.migrate } : {}),
    ...(options.seed !== undefined ? { seed: options.seed } : {}),
    // The read side of the same record the minter above fills. One record, two directions, one process.
    mintedThisRun: minted,
    ...(options.workersSubdomain !== undefined ? { workersSubdomain: options.workersSubdomain } : {}),
    resolveWorkers: async () => workers,
    ...(options.onProgress !== undefined ? { onProgress: options.onProgress } : {}),
    ...(store
      ? {
          secretBindings: async (capabilities) =>
            secretsStoreBindings({
              // A Worker composing no secrets capability declares no secrets, and gets no stanza.
              registry: workerSecretRegistry(capabilities) ?? {},
              scope,
              storeId: store.storeId,
              exists: (name) => store.exists(name),
              // **What makes `pithy feature` true.** Every secret the registry declares mintable is created
              // here, in the branch's own entry, so nothing is shared with a declared environment.
              //
              // Through the store's create-if-absent: absence is checked first, and a run that loses a race
              // for the same entry leaves the winner's value where it is rather than writing over it.
              // **And remembered for the seed that follows, in memory.** A feature's store entries
              // are created here and never readable again, while its seed runs a few steps later in this
              // same process — so a fixture that must seal something under one of these values can only
              // do it now. Nothing minted, nothing remembered; a re-run hands the seed an empty channel.
              mint: storeSecretMinter({
                // The store itself: `create` is what the minter needs, and its outcome is what decides
                // whether this run may claim the value: a discarded `present` would be a record of a value
                // nothing holds.
                store,
                environment: scope.stanza,
                minted,
                ...(options.audit !== undefined ? { audit: options.audit } : {}),
              }),
            }),
        }
      : {}),
    ...(options.audit !== undefined ? { audit: options.audit } : {}),
    // Which feature, on every creation event. `provisionEnvironment` knows the names it wrote; only
    // this caller knows the branch they came from, and that is what an operator reads the trail for.
    auditMetadata: { feature: options.identity.slug, issue: options.identity.issue },
  });
  if (!options.deployHosts) return report;

  // **The indexes the hosts bind that the generic provisioning has no kind for** — a vector host's
  // Vectorize indexes, named for the feature and created with their declared shape, each only if absent. Before
  // the hosts deploy, because a deploy binding an index that does not exist is refused.
  if (options.indexes) {
    for (const index of await everyFeatureIndex(options.capabilities, options.projectDir, options.identity, workers)) {
      await options.indexes.ensure(index);
    }
  }

  // After the configs and the schema: a host deployed before them binds ids nothing wrote yet.
  const hosts = await options.deployHosts();

  // **Bind each app Worker to the hosts that deployed, and to no other (F2).** Written after the deploy, so a
  // host that failed leaves no binding to it for the next `pithy deploy --env feature` to ship.
  const hostKey = (host: { capability: string; owner?: string }): string => `${host.capability}/${host.owner ?? ""}`;
  const deployed = new Set(
    hosts.workers.filter((row) => row.outcome === "deployed" || row.outcome === "unchanged").map(hostKey),
  );
  for (const worker of workers) {
    const hosted = hostedWorkflowEntries(worker.capabilities, scope, worker);
    await bindFeatureHosts({
      workerDir: worker.dir,
      hosted,
      bound: hosted.filter((entry) => deployed.has(hostKey(entry))),
      // The feature's own indexes this Worker's capabilities bind — created above, before any host bound them.
      indexes: options.indexes
        ? await featureIndexesFor(worker.capabilities, options.projectDir, options.identity, worker)
        : [],
    });
  }

  // Every composed host, deployed or unchanged — a skip is as fatal as a failure here, because each one is a
  // Worker the feature's app dispatches into, and a missing row is a host the pass never reached.
  // Every Worker's own composition is read, because one may need a host another's config of the capability does not.
  const expected = featureHostCapabilities([
    ...options.capabilities,
    ...workers.flatMap((worker) => worker.capabilities),
  ]);
  const reasons = [
    ...hosts.problems,
    // A deleted host is one this feature's config no longer needs, so nothing dispatches into it.
    ...hosts.workers.filter((row) => row.outcome !== "deleted" && !deployed.has(hostKey(row))).map(summarizeKitDeploy),
    ...expected
      .filter((capability) => !hosts.workers.some((row) => row.capability === capability))
      .map((capability) => `${capability}: not deployed. Nothing composed it where the kit pass looked.`),
  ];
  if (reasons.length > 0) {
    throw featureHostsRefusal(
      reasons,
      `${options.identity.project}-f${options.identity.issue}-${options.identity.slug}`,
      options.caller,
    );
  }

  // **The feature's `d1` secrets, created by its own manager** — `mintDeclaredSecrets`, the pass
  // `pithy secrets provision` runs, against the manager just deployed. It probes before it mints and writes
  // with `create`, so a secret that is there is never overwritten, a probe that fails is a failed run rather than
  // an absence, and a re-run after any failure creates exactly what is still missing.
  const featureSecrets =
    options.managers && registry && managerMintedSecrets(registry).length > 0
      ? await mintDeclaredSecrets({
          registry,
          dispatcher: options.managers,
          probe: options.managers,
          environments: [FEATURE_ENVIRONMENT],
          ...(options.audit !== undefined ? { audit: options.audit } : {}),
        })
      : undefined;
  return { ...report, hosts: hosts.workers, ...(featureSecrets ? { featureSecrets } : {}) };
}

/** Whether a capability binds Artifacts — the only reason a teardown asks the account about repos. */
function bindsArtifacts(capability: Capability): boolean {
  return capability.requiredBindings.some((binding) => binding.type === "artifacts");
}

/** One deleted resource in the teardown report — a Cloudflare resource, or a Worker script. */
export interface DeprovisionedResource {
  /** The resource kind. `worker` for a Worker script. */
  kind: TeardownKind;
  /** The resource name. */
  name: string;
  /** The resource id that was deleted. A Worker script's is its name, which is all Cloudflare addresses it by. */
  id: string;
}

/** The structured outcome of the remote half of `pithy feature destroy`. */
export interface DeprovisionReport {
  /** Every resource deleted — from the manifest and from the expected-name reconcile. */
  deleted: DeprovisionedResource[];
  /**
   * **Whether a manifest was actually read**.
   *
   * Not whether one was looked for, and not whether the directory it would be in exists: a bare
   * `.worktrees/<issue>-<slug>` left behind by an earlier teardown satisfies both and holds no record.
   * `false` means this run deleted by recomputed name alone, which is a narrower teardown, and the
   * caller says so rather than letting a shorter list speak for it.
   */
  manifest: boolean;
}

/** A carried value arrives as `unknown`; this is the narrowing, never a cast. */
function isDeletedList(value: unknown): value is DeprovisionedResource[] {
  return Array.isArray(value);
}

/**
 * **Where the record of a partial teardown rides out of a failure.**
 *
 * A teardown deletes real infrastructure one resource at a time and has no transaction across them. The
 * fourth delete throws, three databases are already gone, and the return value that would have named
 * them never happens — so the operator is told the teardown failed and nothing about what it destroyed.
 * That is the report `pithy feature destroy` exists to produce, so it rides out of the throw.
 *
 * The mechanism is `partialWriteReport`'s, the same one `mintDeclaredSecrets` carries its minted secrets
 * on. Carried, never replaced: the failure the operator reads is the failure that happened.
 */
const deprovisionReport = partialWriteReport<DeprovisionedResource[]>("pithy.cli.deprovisionReport", isDeletedList);

/**
 * What a failed {@link deprovisionFeature} run deleted before it failed, in deletion order. Empty when
 * the thrown thing carries no report — which is the honest answer for a throw from anywhere else.
 */
export function deletedBeforeFailure(error: unknown): DeprovisionedResource[] {
  return deprovisionReport.read(error) ?? [];
}

/** Options for {@link deprovisionFeature}. */
export interface DeprovisionFeatureOptions {
  /** Where the feature's configs are read from — its own worktree, or the checkout standing in for it. */
  projectDir: string;
  /**
   * Where the feature's `.pithy-feature.json` is, or `null` when this machine does not have it.
   *
   * Omitted means {@link projectDir}, which is the inferred path: the run is standing in the feature.
   * `pithy feature destroy --branch` passes the feature's own worktree, or `null` for a runner — and a
   * `null` narrows the teardown to recomputed names, which the caller publishes rather than passing over.
   */
  manifestDir?: string | null;
  /** The feature identity — project/issue/slug — for recomputing expected resource names. */
  identity: FeatureIdentity;
  /**
   * Every capability the feature spans (the union of its Workers'), whose bindings define the exact set of
   * names this feature could have created — the same union `provision` named them from.
   */
  capabilities: Capability[];
  /** The environment being torn down — recorded on each audit event, since the trail lands elsewhere. */
  env: string;
  /** The provisioners to delete through. */
  provisioners: ResourceProvisioners;
  /**
   * The account's Worker scripts. Required beside `provisioners` rather than optional: a teardown
   * that could run without it would leave every feature's Workers deployed.
   */
  scripts: WorkerScripts;
  /**
   * The account's Workflow definitions. Required for the same reason: every kit host a feature deploys
   * hosts Workflows, and Cloudflare does not say that deleting the script deletes them.
   */
  workflows: WorkflowDefinitions;
  /**
   * The feature's own indexes, recomputed from what the branch composes and deleted by name. Omitted when
   * no account is reachable for them.
   */
  indexes?: FeatureIndexes;
  /**
   * The repos in the feature's own Artifacts namespace, listed and deleted when anything the feature
   * composes binds `artifacts`, and then the namespace. Omitted when no account is reachable for them.
   */
  repos?: FeatureRepos;
  /**
   * The project's Workers, as the branch has them now — each one's two names are what the scripts a
   * feature deployed before scripts were recorded are recomputed from. Empty when they cannot be known;
   * the manifest's own record still runs. A Worker's own `capabilities` decide which hosts and indexes it owns;
   * without them, it is taken to compose every capability the feature spans.
   */
  workers: readonly (Pick<ProvisionWorker, "name" | "dir" | "ownBindings"> &
    Partial<Pick<ProvisionWorker, "capabilities">>)[];
  /**
   * The account's Secrets Store, when one is reachable. Teardown removes every entry this feature could
   * have created — and only those. An entry left behind is a live credential in a flat, account-wide
   * namespace with nothing pointing at it.
   */
  store?: SecretsStore;
  /** Audit emitter. Defaults to recording nothing, so a caller without audit wiring still works. */
  audit?: CliAuditEmit;
}

/**
 * Delete a feature's Workflows, its Worker scripts, then its Cloudflare resources and store entries.
 *
 * **Every kit host too**, by the name each registry host takes for this feature, and **every Workflow
 * those scripts host, explicitly and first** — Cloudflare does not document that deleting a script deletes its
 * Workflows, so teardown does not rely on it.
 *
 * **Scripts before resources.** A script deployed against a database that is already gone answers on
 * workers.dev and fails on its first binding read; deleting it before its resources means there is never
 * a moment a reachable Worker is bound to nothing. Each script is the manifest's record, then every name
 * the current Workers could have deployed under — both shapes, see `featureWorkerScriptNames` — and each
 * is deleted only once the account confirms it is there, because a named script may never have deployed.
 * Each delete is forced, because a feature's Workers bind each other and Cloudflare refuses to delete a
 * callee its caller still binds: `web` calling `api` sorts the callee first, and teardown never finished.
 *
 * Resources: first every name the manifest records, each deleted by the id the account answers for it, then reconcile —
 * for every binding the enabled capabilities declare, recompute the exact resource name (the same function
 * `provision` named it with) and delete it if it still exists. This catches a partial-failed `provision`
 * (a resource created in the tiny window before the manifest recorded it) without a prefix scan — an exact
 * name can never collide with a sibling feature whose slug is a hyphen-prefix of this one's, which a
 * `startsWith` scan would. Idempotent: every delete tolerates an already-gone resource, and a missing
 * manifest is fine, so it exits 0 even when there is nothing left to remove. Removes the manifest file last.
 *
 * **There is no deployed-environment counterpart, deliberately.** `pithy provision --env prod` creates; no
 * command deletes. A staging or production database is not a build artifact, and the one-word difference
 * between tearing down a branch and tearing down production is not a difference a flag should carry.
 */
export async function deprovisionFeature(options: DeprovisionFeatureOptions): Promise<DeprovisionReport> {
  // **The feature's own manifest, or none at all.** `manifestDir` is the feature's worktree, and
  // `null` says this machine does not have it — a runner tearing down a merged pull request. Falling back
  // to `projectDir` would read *a* manifest belonging to whatever the cwd is, which is either another
  // feature's teardown instructions or nothing; the caller reports the absence instead.
  const path = options.manifestDir === null ? null : manifestPath(options.manifestDir ?? options.projectDir);
  const manifest = path === null ? null : await readManifest(path);
  const deleted: DeprovisionedResource[] = [];
  const seen = new Set<string>(); // `${kind}:${id}` — never delete the same resource twice.

  const audit = options.audit ?? (async () => {});
  const record = async (kind: TeardownKind, name: string, id: string): Promise<void> => {
    deleted.push({ kind, name, id });
    // `warning`, not `info`: this destroys real infrastructure, and in CI no human saw it happen.
    await audit({
      environment: options.env,
      action: ProvisionAuditActions.resourceDeleted,
      outcome: "success",
      severity: "warning",
      resourceType: AUDIT_RESOURCE_TYPE[kind],
      resourceId: id,
      metadata: { name, feature: options.identity.slug, issue: options.identity.issue },
    });
  };
  const remove = async (kind: FeatureResourceKind, name: string, id: string): Promise<void> => {
    const key = `${kind}:${id}`;
    if (seen.has(key)) return;
    await options.provisioners[kind].delete(id);
    seen.add(key);
    await record(kind, name, id);
  };
  const removeScript = async (name: string): Promise<void> => {
    const key = `worker:${name}`;
    if (seen.has(key)) return;
    // Seen once asked, deployed or not: a name the account just said is absent is not asked about twice.
    seen.add(key);
    if (!(await options.scripts.exists(name))) return;
    await options.scripts.delete(name);
    await record("worker", name, name);
  };

  // What each Worker owns, read before anything is deleted, so a manifest that will not parse stops the teardown
  // here rather than halfway through it.
  const owning = await Promise.all(
    options.workers.map(async (worker) => ({
      dir: worker.dir,
      ownBindings: worker.ownBindings ?? (await readOwnBindings(worker.dir)),
      capabilities: worker.capabilities ?? options.capabilities,
    })),
  );
  const owned = ownedBindingsOf(owning);

  // Everything from here destroys infrastructure, and `deleted` grows one resource at a time. A throw anywhere
  // inside carries the list on the failure, since that record is the command's entire output, and the failure
  // itself is rethrown untouched: teardown still stops, because a
  // delete that failed for a reason belonging to the account — a revoked token, a resource another
  // project holds — is not a reason to keep deleting.
  try {
    assertManifestBelongs(options.identity, manifest, options.manifestDir ?? options.projectDir);
    // Every script this feature could have deployed, named before anything is deleted: the manifest's record;
    // every name the current Workers could have deployed under — a feature provisioned before scripts were
    // recorded has none in its manifest, and a long-lived one may run under the doubled shape; and every
    // kit host this feature could have stood up, whatever the branch composes now — a host deployed
    // before its capability left the branch is still the feature's, and an exact name reaches nobody else's.
    const scripts = new Set<string>();
    for (const script of manifest?.scripts ?? []) {
      if (isScriptOwnedByFeature(options.identity, script)) scripts.add(script.name);
    }
    for (const worker of options.workers) {
      for (const name of featureWorkerScriptNames(options.identity, provisionWorkerNames(worker))) scripts.add(name);
    }
    const owners = [...new Set(owned.map((binding) => binding.app))];
    for (const host of featureHostScripts(options.identity, owners)) scripts.add(host.script);

    // **Their Workflows first, by name, before the scripts that host them.** Cloudflare documents that
    // deleting a Workflow leaves its script alone, and says nothing of the reverse, so teardown does not rely on
    // a script taking its Workflows with it. Found by exact hosting-script name, so nothing else's is reached.
    for (const workflow of await options.workflows.hostedBy(scripts)) {
      await options.workflows.delete(workflow);
      await record("workflow", workflow, workflow);
    }
    for (const name of scripts) await removeScript(name);

    // The feature's own indexes, by the names its hosts' `featureIndexes` compose — after the scripts that bind them.
    if (options.indexes) {
      const indexes = await everyFeatureIndex(options.capabilities, options.projectDir, options.identity, owning, {
        skipUncomposable: true,
      });
      for (const index of indexes) {
        if (await options.indexes.remove(index.name)) await record("vectorize", index.name, index.name);
      }
    }

    // **The repos in the feature's own Artifacts namespace**, after the scripts that bind them. Every repo in
    // it, because the namespace is the feature's and nothing else's: `isFeatureOwnedName` reads it back as this
    // branch's alone. Asked only where something binds `artifacts`, because a project that never did holds no
    // `artifacts:write`, and a teardown refused for a permission it never needed is a teardown that leaks the rest.
    const repos = options.repos && options.capabilities.some(bindsArtifacts) ? options.repos : null;
    const namespace = featureScope(options.identity).artifactsNamespace;
    if (repos) {
      for (const repo of await repos.list(namespace)) {
        const name = `${namespace}/${repo}`;
        if (await repos.remove(namespace, repo)) await record("artifacts", name, name);
      }
    }

    for (const resource of manifest?.resources ?? []) {
      // Only delete what this feature could have named. An entry pointing anywhere else is not ours to
      // remove — the reconcile pass below re-derives every real name from the identity anyway, so nothing
      // legitimate is lost by distrusting the file.
      if (!isOwnedByFeature(options.identity, resource)) continue;
      // **The id is the account's, never the file's.** The name check passes for a crafted entry that pairs
      // the feature's own composed name with production's id, and every kind deletes by id. So the id deleted
      // is the one the account answers for that name, and an entry whose name stands nowhere deletes nothing.
      const found = await options.provisioners[resource.kind].find(resource.name);
      if (found) await remove(resource.kind, resource.name, found.id);
    }

    // Reconcile by exact expected name — a resource `provision` may have created but not yet recorded.
    //
    // **Deliberately unfiltered by `declinedBindings`.** Every other reader of this function skips a
    // declined binding, and this one must not: a decline stops a resource being *created*, and says
    // nothing about one created before the decline was written. Filtering here would leave exactly those
    // resources behind — a teardown that exits 0 having orphaned the thing it was run to remove, which is
    // the worst failure a cleanup path has. Teardown scans the whole declared set, always.
    for (const { binding, kind } of provisionableBindings(options.capabilities)) {
      const name = featureResourceName(options.identity, binding, kind);
      const found = await options.provisioners[kind].find(name);
      if (found) await remove(kind, name, found.id);
    }
    // And every resource a Worker owns, by the owned name, from the branch's own `ownBindings`.
    for (const { app, binding, kind } of owned) {
      const name = featureResourceName(options.identity, binding, kind, app);
      const found = await options.provisioners[kind].find(name);
      if (found) await remove(kind, name, found.id);
    }

    // The feature's own store entries, by recomputed name — the same rule the resources above follow, and
    // the same reason: an exact name is the only thing that cannot reach a sibling's or an environment's.
    // Every one is the feature's own, a `global` secret's included: `featureScope` names a feature's
    // entry for it, so removing that entry cannot touch the project's value.
    if (options.store) {
      const scope = featureScope(options.identity);
      // The union, as provisioning bound it — never capability by capability: asked alone whether it composes the
      // secrets capability, email would find its link-signing key in no registry at all.
      const registry: SecretRegistry = workerSecretRegistry(options.capabilities) ?? {};
      for (const [binding, entry] of Object.entries(registry)) {
        if (entry.backend !== "cf-secrets-store" || entry.keyed) continue;
        // `global` included: a feature's entry for a global secret is its own too.
        await options.store.remove(scope.secretEntry(binding, entry.scope));
      }
      // The feature's master key, which no Worker's registry declares: the manager binds it.
      await options.store.remove(masterKeySecretName(options.identity.project, FEATURE_ENVIRONMENT, options.identity));
      // And its field key, which the manager binds whatever the registries say.
      await options.store.remove(fieldKeysSecretName(options.identity.project, FEATURE_ENVIRONMENT, options.identity));
    }
    // No rate-limit teardown: a feature's namespaces are fixed per limiter and shared by every feature.
    // Nothing to revoke: a feature's manager holds no Cloudflare API token.

    // **The Artifacts namespace last of all.** Cloudflare made it on the first repo and nothing else ever
    // deletes it. A repo delete is answered 202 and finishes later, so the namespace can still answer 409 after
    // every retry: a passing state, not an account fault, and the one failure here that is expected. Last, so it
    // cannot leave the feature's D1, KV, R2, queues and store entries live behind it, and so the repos get the
    // whole teardown to finish going. Its throw still fails the run and keeps the manifest for the re-run that
    // takes it. One a feature never made, or a run before this one already took, is nothing to do.
    if (repos && (await repos.removeNamespace(namespace))) await record("artifacts-namespace", namespace, namespace);
  } catch (error) {
    // Carried, never replaced. `deleted` is what this run destroyed, by kind, name and id — the three
    // facts an operator needs to finish the teardown by hand. Nothing from the throw is copied into it.
    throw deprovisionReport.carry(error, deleted);
  }

  // The manifest is removed only on a clean pass, and only the one that was actually read. It is the
  // record of what is left to delete, and a teardown that failed partway is precisely when a re-run
  // needs it.
  if (path !== null) await rm(path, { force: true });
  return { deleted, manifest: manifest !== null };
}
