// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Capability } from "@pithy-sh/core/src/capability/capability";
import { type Caller, callerOf, commandName } from "@pithy-sh/core/src/cli/command";
import { PreconditionFailedError, ValidationError } from "@pithy-sh/core/src/error/pithyError";
import type { FeatureIdentity } from "@pithy-sh/core/src/naming/feature";
import { environmentScope, featureScope, type ProvisionScope } from "@pithy-sh/core/src/naming/provisionScope";
import type { SecretDispatcher, SecretProbe } from "@pithy-sh/secrets/src/cli/dispatch";
import { isProvisionableSecret, type SecretRegistry } from "@pithy-sh/secrets/src/registry";
import { defineCommand } from "citty";
import { z } from "zod";
import { type CliAuditEmit, createCliAudit } from "../audit/cliAudit";
import { ManifestFault } from "../capabilities/manifests";
import { MintedSecret, mintReportLines, storeSecretMinter } from "../capabilities/mintSecrets";
import { buildSecretDispatcher } from "../capabilities/secretsDispatcher";
import { CloudflareSecretsProvisioner } from "../capabilities/secretsProvisioner";
import { cloudflareFeatureIndexes } from "../capabilities/vectorProvisioner";
import { cloudflareClients, cloudflareWorkflows } from "../cloudflare/clients";
import { type CloudflareAccountSelection, cloudflareAccountConfirmation, cloudflareEnv } from "../cloudflare/config";
import { accountWorkersSubdomain } from "../cloudflare/workersSubdomain";
import { withContract } from "../contract/commandContract";
import { EVENTS_ARG, EVENTS_NEED_JSON, eventsOption, eventsRecord } from "../contract/events";
import { featureOwnedIds } from "../feature/hosts";
import { branchIdentity } from "../feature/identity";
import { FeatureResource } from "../feature/manifest";
import { provisionFeature } from "../feature/provision";
import { DRY_RUN_ARG, type Plan, PlanKey, planText } from "../plan/plan";
import { resolveWorkersFor } from "../project/composeFor";
import {
  administersItself,
  loadProject,
  loadProjectCloudflare,
  loadProjectEnvironments,
  projectCloudflareAccount,
  requireProjectName,
} from "../project/config";
import { deployKitWorkers, KitWorkerDeploy, summarizeKitDeploy } from "../project/deployKit";
import { requireManagedEnvironment } from "../project/environment";
import { projectCapabilities, type ResolvedWorker } from "../project/workerScope";
import { assertProvisionConfirmed, provisionConfirmPhrase } from "../provision/confirm";
import { plannedFeatureHosts, planProvision } from "../provision/dryRun";
import {
  type ProvisionedDecline,
  type ProvisionedResource,
  type ProvisionProgress,
  type ProvisionReport,
  type ProvisionWorker,
  provisionEnvironment,
} from "../provision/environment";
import { mintedThisRun } from "../provision/mintedThisRun";
import { type ProvisionMode, requireProvisionMode } from "../provision/mode";
import { type PendingSecrets, pendingSecretLines, pendingSecrets } from "../provision/pendingSecrets";
import { formatProvisionPlan, manifestFaultLines, provisionPlan } from "../provision/plan";
import {
  AUDIT_DESTINATION_ENV,
  cloudflareProvisioners,
  type FeatureIndexes,
  type ResourceProvisioners,
} from "../provision/resources";
import { type MintStoreSecret, secretsStoreBindings, workerSecretRegistry } from "../provision/secretBindings";
import { storeEntryRemedy } from "../provision/secretEntryRemedy";
import { cloudflareSecretsStore, type SecretsStore } from "../provision/store";
import { provisionNextEntry } from "../provision/undeployed";
import { canceled } from "../terminal/exitClass";
import { mayPrompt } from "../terminal/inputMode";
import { NextKey, type NextStep } from "../terminal/nextSteps";
import { eventsProgress, formatDone, formatJsonLine, withErrorReporting } from "../terminal/output";
import { commandProgress } from "../terminal/progress";

/**
 * `pithy provision --env <name>` and `pithy provision --feature` — **one command, because provisioning is
 * one job.**
 *
 * Both create an environment's Cloudflare resources, write their ids into each Worker's config, and
 * migrate. They differ only in how the target environment is *named*: declared in the root
 * `pithy.config.ts`, or derived from the checked-out branch. That is a flag, not a different verb.
 *
 * **The safety is in the scope, not in the spelling.** A `ProvisionScope` carries the resource naming and
 * the `env.<name>` stanza the ids are written into, as one value — so a feature-named resource
 * landing in a declared environment's stanza of a checked-in config is unexpressible rather than merely
 * refused. Nothing about that depends on which words were typed, which is what leaves one command free to
 * carry both modes.
 *
 * **The one real difference is persistence, and the command says so on every run.** `--env` writes
 * `env.<name>` into the tracked `wrangler.jsonc`: long-lived ids a human reviews in a pull request.
 * `--feature` writes a generated config under the already-ignored `.wrangler/`: one job's output,
 * rebuilt every run and never committed. A single flag that flips whether output is committed will
 * eventually surprise someone, so each run names the file it wrote and whether that file is committed,
 * in the human summary and as `--json`'s `committed`. It is also what keeps the standing rule checkable
 * rather than remembered — **a CI build process never commits back to the repository**: a pipeline runs
 * `--feature` and has nothing to commit.
 *
 * **It is still its own command, and `deploy` refuses rather than calling it.** A deploy that silently
 * creates account resources is hard to review. `pithy deploy --env staging` names this command instead of
 * failing inside wrangler.
 *
 * **There is no `pithy deprovision`.** `pithy feature destroy` reverses a branch's environment because a
 * branch's environment is disposable. Staging and production are not, and the one-word difference between
 * the two is not a difference a flag should carry.
 */

/** Build the CF control-plane provisioners from the environment's credentials, or null when they are absent. */
async function buildProvisioners(account: CloudflareAccountSelection | null): Promise<ResourceProvisioners | null> {
  const vars = cloudflareEnv({ account });
  const accountId = vars.CLOUDFLARE_ACCOUNT_ID ?? "";
  const apiToken = vars.CLOUDFLARE_API_TOKEN ?? "";
  if (!accountId || !apiToken) return null;
  // What vouches for that id travels with it. `find` is find-or-create's first half, and an empty
  // listing from an account nothing claims is not the absence the second half reads it as.
  const confirmation = cloudflareAccountConfirmation({ account });
  return cloudflareProvisioners(await cloudflareClients({ accountId, apiToken }), { accountId, confirmation });
}

/**
 * The account's Secrets Store, or `null` when this project has recorded no store id.
 *
 * Absent is a degraded environment, never a failed command: a project composing no `secrets` capability
 * needs no store, and one that does gets its `secrets_store_secrets` stanza — the binding `pithy add`
 * deliberately could not write, and nothing came back for.
 */
async function buildStore(account: CloudflareAccountSelection | null): Promise<SecretsStore | null> {
  const vars = cloudflareEnv({ account });
  const accountId = vars.CLOUDFLARE_ACCOUNT_ID ?? "";
  const apiToken = vars.CLOUDFLARE_API_TOKEN ?? "";
  const storeId = vars.SECRETS_STORE_ID ?? "";
  if (!accountId || !apiToken || !storeId) return null;
  return cloudflareSecretsStore(await cloudflareClients({ accountId, apiToken }), storeId);
}

/**
 * **A feature's secrets infrastructure, over the account** — the provisioner and the manager dispatcher
 * `pithy secrets provision` uses, each bound to this feature, or `null` without the credentials and the store
 * id they need. The provisioner mints the feature's own manager token and master key; the dispatcher reaches
 * the feature's own manager, once `deployKitWorkers` has deployed it, to create its `d1` secrets.
 */
async function featureSecretsInfrastructure(
  account: CloudflareAccountSelection | null,
  identity: FeatureIdentity,
  audit: CliAuditEmit,
): Promise<{ secrets: CloudflareSecretsProvisioner; managers: SecretDispatcher & SecretProbe } | null> {
  const vars = cloudflareEnv({ account });
  const accountId = vars.CLOUDFLARE_ACCOUNT_ID ?? "";
  const apiToken = vars.CLOUDFLARE_API_TOKEN ?? "";
  const storeId = vars.SECRETS_STORE_ID ?? "";
  if (!accountId || !apiToken || !storeId) return null;
  const cf = await cloudflareClients({ accountId, apiToken });
  const secrets = new CloudflareSecretsProvisioner({
    cf,
    account: { accountId, confirmation: cloudflareAccountConfirmation({ account }) },
    project: identity.project,
    storeId,
    // A feature's manager is deployed with its other kit hosts, by `deployKitWorkers`, never by this.
    deploy: async () => {
      throw new ValidationError({
        message: "A feature's secrets manager is deployed with its other kit Workers.",
        detail: "featureSecretsInfrastructure: deployManager is not part of a feature run",
      });
    },
    audit,
    feature: identity,
  });
  return { secrets, managers: await buildSecretDispatcher(accountId, apiToken, identity.project, identity) };
}

/**
 * **The feature's own indexes, over the account**, or `null` without credentials. Built for every run: an
 * index is created only for a host whose registry entry declares one, so a project with none makes no call.
 */
export async function featureIndexSeam(
  projectDir: string,
  account: CloudflareAccountSelection | null,
  project: string,
): Promise<FeatureIndexes | null> {
  const vars = cloudflareEnv({ account });
  const accountId = vars.CLOUDFLARE_ACCOUNT_ID ?? "";
  const apiToken = vars.CLOUDFLARE_API_TOKEN ?? "";
  if (!accountId || !apiToken) return null;
  return cloudflareFeatureIndexes({
    projectDir,
    cf: await cloudflareClients({ accountId, apiToken }),
    accountId,
    apiToken,
    project,
    workflows: await cloudflareWorkflows({ accountId, apiToken }),
  });
}

/**
 * The audit emitter. Provisioning creates real infrastructure under a real token, and it runs headlessly
 * in CI, so every creation leaves a record of what was made and under whose credentials.
 *
 * The trail lands in the project's own top-level database — the environment being provisioned may not
 * have one yet, which is the whole point of the command.
 */
async function buildAudit(
  projectDir: string,
  capabilities: Capability[],
  account: CloudflareAccountSelection | null,
): Promise<CliAuditEmit> {
  const vars = cloudflareEnv({ account });
  const accountId = vars.CLOUDFLARE_ACCOUNT_ID ?? "";
  const apiToken = vars.CLOUDFLARE_API_TOKEN ?? "";
  if (!accountId || !apiToken) return async () => {};
  return createCliAudit({
    projectDir,
    // Routing, not truth: each event names the environment it acted on. Claiming this as `actedOn`
    // would blame `dev` for a change to production — the regression `auditDestination.test.ts` pins.
    env: AUDIT_DESTINATION_ENV,
    capabilities,
    clients: await cloudflareClients({ accountId, apiToken }),
    apiToken,
  });
}

/** The interactive confirm prompt for a production environment. Names what is about to happen first. */
export function confirmPrompt(env: string): () => Promise<string> {
  return async () => {
    const { isCancel, text } = await import("@clack/prompts");
    const answer = await text({
      message: `This creates Cloudflare resources in ${env}. Type "${provisionConfirmPhrase(env)}" to confirm:`,
    });
    if (isCancel(answer)) canceled();
    return answer;
  };
}

/** Refuse a run with no credentials, naming the environment it was for. */
async function requireProvisioners(
  account: CloudflareAccountSelection | null,
  target: string,
): Promise<ResourceProvisioners> {
  const provisioners = await buildProvisioners(account);
  if (provisioners) return provisioners;
  throw new PreconditionFailedError({
    message: "Cloudflare credentials are missing.",
    action: `Run ${commandName("cloudflare connect")}, or set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN, to provision ${target}.`,
  });
}

/** Everything `pithy provision` reads off the command line. */
export interface ProvisionRunOptions {
  /**
   * The project root. Defaults to the working directory.
   *
   * A seam, and one the refusal gate needs: `commands/provision.test.ts` proves the mode is refused
   * before anything is read by pointing this at a directory that is not a project at all, which a test
   * that had to `chdir` could not do without racing every other suite in the pool.
   */
  projectDir?: string;
  /** `--env <name>`: a declared environment. */
  env?: string | undefined;
  /** `--feature`: this branch's own environment. */
  feature: boolean;
  /** `--yes`. Required for a declared environment; never sufficient for production. */
  yes: boolean;
  /** `--confirm <phrase>`: the production phrase, for a headless run. */
  confirm?: string | undefined;
  /** `--seed`: also load fixtures. A feature environment is always seeded, so this adds nothing to it. */
  seed: boolean;
  /** `--json`. */
  json: boolean;
  /** The caller's own run, the one input a line naming it again is built from. */
  caller?: Caller<"provision">;
  /** `--events`: with `--json`, a progress record per step before the report. */
  events?: boolean;
  /** `--dry-run`: plan the run, and create, write and migrate nothing. */
  dryRun?: boolean;
  /** `--repoint`: with `--env`, point a binding at the resource this run names even where its stanza holds another. */
  repoint?: boolean;
}

/**
 * A Worker's `secrets_store_secrets` entries, over one store, minting through `mint` — the seam both the run
 * and its plan hand `provisionEnvironment`, so the two bind the same secrets by the same rule.
 */
function storeBindings(store: SecretsStore, scope: ProvisionScope, mint: MintStoreSecret) {
  return async (workerCapabilities: Capability[]) =>
    secretsStoreBindings({
      // A Worker composing no secrets capability declares no secrets, and gets no stanza.
      registry: workerSecretRegistry(workerCapabilities) ?? {},
      scope,
      storeId: store.storeId,
      exists: (name) => store.exists(name),
      mint,
    });
}

/**
 * One resource, as a line: what it is called, and whether this run made it or found it.
 *
 * One sentence, one writer. It is printed as the resource settles, and in the summary when nothing streamed;
 * two copies of it would drift the first time one of them was reworded, and an operator comparing a streamed
 * line against a summary line would have no way to tell a rewording from a different resource.
 */
function resourceLine(resource: ProvisionedResource): string {
  return `${resource.name}: ${resource.created ? "created" : "exists"}.`;
}

/**
 * **Where a provisioning run narrates itself, or nothing at all.**
 *
 * The gate is `--json` and only `--json`: every command is agent-drivable, and a machine reads exactly one
 * line. It is deliberately **not** the `interactive` boolean the confirm prompt uses — that one also asks
 * whether a TTY is attached, and a run in CI is the run whose log most needs to say where it got to. A
 * non-TTY simply renders these lines plain, which is what the whole terminal seam already does with color.
 *
 * **The decision and the lines are `terminal/progress.ts`'s, and this is the adapter**, so every command
 * narrates the same way. What is here is the only part that is genuinely about provisioning: a resource
 * has a name, and it was created or it already existed.
 *
 * **Under `--json --events` it is a record per resource instead**: the start carries the binding and
 * kind, the settle the row `resources` will list, beside the line a person would have read.
 */
export function provisionProgress(options: { json: boolean; events?: boolean }): ProvisionProgress | undefined {
  const progress = options.json && options.events ? eventsProgress("provision") : commandProgress(options);
  if (!progress) return undefined;
  return (event) =>
    // `▸ <name>...` before the find, then the settled line as the resource settles.
    progress(
      event.phase === "start"
        ? { phase: "start", what: event.name, data: { binding: event.binding, kind: event.kind } }
        : { phase: "settled", line: resourceLine(event.resource), data: { resource: event.resource } },
    );
}

/**
 * One Worker resolution, read as many times as a run needs it.
 *
 * The plan and the work must name the same Workers, and the cheapest way to guarantee that is to resolve
 * them once and hand the same array to both. Memoized on the promise rather than the result, so two
 * callers racing it still share one read. Composed for the environment being provisioned.
 */
function workerSetOnce(projectDir: string, environment: string): () => Promise<ResolvedWorker[]> {
  let pending: Promise<ResolvedWorker[]> | null = null;
  return () => (pending ??= resolveWorkersFor(environment, { projectDir }));
}

/** The provisioning view of a resolved Worker: where it lives, what it composes, what it declines. */
function provisionWorkers(workers: readonly ResolvedWorker[]): ProvisionWorker[] {
  return workers.map((worker) => ({
    name: worker.name,
    dir: worker.dir,
    capabilities: worker.capabilities,
    config: worker.config,
    ownBindings: worker.target.ownBindings ?? [],
  }));
}

/** One line per file written: what landed there, and what happens to it next. */
function describeConfigs(report: ProvisionReport): string[] {
  return report.configs.map((config) => {
    const what = config.ids === 0 ? config.path : `${config.ids} id${config.ids === 1 ? "" : "s"} into ${config.path}`;
    // The whole point of the line: one flag decides whether these bytes are reviewed and kept, or thrown
    // away and rebuilt. Saying which costs a sentence and saves someone committing a build artifact — or
    // wondering why an id they were told to commit is not in `git status`.
    const fate = report.committed
      ? `Commit ${config.ids > 1 ? "them" : "it"}.`
      : "Ignored, and rebuilt on the next run.";
    return `Wrote ${what}. ${fate}`;
  });
}

/**
 * **What this command declares and cannot create**, and who can — which is not the same answer in both
 * modes. See `provision/pendingSecrets.ts`, which holds the reasoning and the sentences.
 */
function deferredSecrets(capabilities: Capability[], mode: ProvisionMode): PendingSecrets {
  return pendingSecrets(workerSecretRegistry(capabilities) ?? {}, mode);
}

/**
 * **What this run left out, and why — one line per Worker's declaration.**
 *
 * A decline is the one input that removes work, and the summary lists what was made, so without these lines
 * a decline honored and a decline dropped on the floor would print the same output.
 * The reason string is mandatory in `declinedBindings` precisely so a report can hand it back, so it goes
 * out verbatim — it is the adopter's own sentence, and rewording it would lose the one fact the line has
 * that the binding name does not.
 *
 * One sentence per outcome, because reading any two of them as one is a lie an operator acts on:
 *
 * - **Declined, and nothing created for it** — the ordinary case. **"by this run"**, and the words are
 *   load-bearing: adding a decline to an environment that was already provisioned is the *likeliest* way
 *   to reach this line, and there the bucket is in the account and the Worker's stanza still binds it,
 *   because provisioning upserts and never deletes (`applyProvisionedEnv`, and docs/CLI.md says so on
 *   purpose). A bare "Not created." claims a fact about an account this run did not check, and the
 *   operator concludes the decline took effect while the Worker still deploys against the resource.
 * - **Declined and created anyway** — a sibling Worker declares the same binding name and wants it, which
 *   is how two Workers share a database. This Worker's stanza leaves it out; the resource is there.
 * - **Declined and refused, or naming nothing** — a `required` or `undeclinable` binding, or a name no
 *   composed capability declares. Nothing was left out, and the run says so rather than printing the
 *   silence a project that declines nothing prints. The likeliest typo in a decline is in the binding
 *   name, and that one lands here.
 * - **Unreadable** — one typo in the block and every declined resource is created. That state collapses
 *   to an empty set at the filter, so without this line the run is indistinguishable from a project that
 *   declines nothing, which is the failure the whole declaration exists to prevent.
 */
function describeDeclines(report: ProvisionReport): string[] {
  return report.declined.flatMap((entry) => {
    if (entry.state === "invalid") {
      return [
        `declinedBindings in ${entry.worker}'s pithy.config.ts cannot be read, so nothing was left out: ${entry.problem}`,
      ];
    }
    return entry.declines.map((decline) => `${declineFate(decline, entry.worker)} — ${decline.reason}`);
  });
}

/**
 * The half of a decline line before the adopter's own sentence: what it is, and what became of it.
 *
 * The kind rides with the name wherever there is one, so the lines stack in a column an operator can
 * skim. `unrecognized` is the one state with no kind to name, because it resolved against no binding.
 */
function declineFate(decline: ProvisionedDecline, worker: string): string {
  const named = decline.state === "unrecognized" ? decline.name : `${decline.name} (${decline.type})`;
  const declined = `${named} declined by ${worker}.`;
  switch (decline.state) {
    case "honored":
      return decline.wantedBy.length === 0
        ? `${declined} Not created by this run.`
        : `${declined} Created anyway for ${decline.wantedBy.join(", ")}.`;
    case "required":
      return `${declined} ${decline.capability} requires it, so nothing was left out.`;
    case "undeclinable":
      return `${declined} Its kind cannot be declined, so nothing was left out.`;
    default:
      return `${declined} Nothing it composes declares it, so nothing was left out.`;
  }
}

/**
 * Write the report: one JSON line, or the human summary.
 *
 * Exported for its tests. It is the whole of what an operator sees of a run that created nothing, and a
 * command whose output is only reachable by provisioning against a live account is a command whose output
 * nothing checks.
 */
export function writeReport(
  report: ProvisionReport,
  options: {
    json: boolean;
    seeded: boolean;
    pending: PendingSecrets;
    /**
     * The project's merged secret registry — read for one fact and one only: a missing entry's declared
     * `scope`, which decides whether its `pithy secrets create` carries `--env`.
     *
     * `ProvisionedSecret` does not carry the scope and this report cannot invent it: `secretWriteTargets`
     * refuses `--env` on a `global` secret, so a remedy that guessed would be the third round of this
     * issue printed by a different command. The registry is the authority both reports read, which is
     * what makes them able to agree.
     */
    registry: SecretRegistry;
    /**
     * Whether each resource already printed its own line as it settled.
     *
     * The summary's resource block **moves** rather than being joined by a second copy: with the lines
     * arriving in place, interleaved with the `▸` step that produced each one, repeating them at the end
     * says nothing the scrollback above does not already say in better order. Everything else in the
     * summary stays — those are facts about the run as a whole, not about one resource.
     *
     * Defaulted off, because `--json` streams nothing and neither does any caller that passes no sink.
     */
    streamed?: boolean;
    /**
     * The plan, under `--dry-run`. The report beside it is the run's as it would be; the plan is what
     * would change, and the text output is the plan alone.
     */
    plan?: Plan;
    /** What the run left required: `pithy deploy`, when a Worker it names is not deployed. JSON only. */
    next?: NextStep[];
  },
): void {
  if (options.json) {
    process.stdout.write(
      `${formatJsonLine({
        command: "provision",
        ...report,
        pendingSecrets: options.pending.names,
        pendingSecretsRemedy: options.pending.remedy,
        dryRun: options.plan !== undefined,
        // Absent from the line when there is none: `JSON.stringify` drops an undefined member.
        plan: options.plan,
        next: options.next,
      })}\n`,
    );
    return;
  }
  if (options.plan !== undefined) {
    for (const line of manifestFaultLines(report.manifestFaults)) process.stderr.write(`${line}\n`);
    for (const line of planText(options.plan)) process.stdout.write(`${line}\n`);
    for (const line of pendingSecretLines(options.pending)) process.stdout.write(`${line}\n`);
    process.stdout.write("Dry run. Nothing written.\n");
    return;
  }
  if (!options.streamed) {
    for (const resource of report.resources) process.stdout.write(`${resourceLine(resource)}\n`);
  }
  // **First of the summary lines, because it is what puts the lines under it in doubt.** A capability
  // whose manifest would not parse still gets its resources created — the bindings come from the composed
  // instance — but under the generic `<project>-<env>-<binding>` name, because `scope` and `resource` are
  // read out of the file nobody could open. A project-global database created per environment is
  // a split nothing else reports, and without this line the run reporting it is byte-identical to a
  // healthy one. To stderr, like `pithy add`'s and for the same reason: it is a defect in someone's
  // package rather than a fact about this run, and a `--json` consumer already has it as `manifestFaults`.
  for (const line of manifestFaultLines(report.manifestFaults)) process.stderr.write(`${line}\n`);
  // Beside what was made, because it is the same subject: what this environment has, and what it does not.
  for (const line of describeDeclines(report)) process.stdout.write(`${line}\n`);
  for (const line of describeOwnership(report)) process.stdout.write(`${line}\n`);
  for (const worker of report.workers) {
    process.stdout.write(`${worker.worker} deploys as ${worker.name}.\n`);
  }
  for (const service of report.services) {
    process.stdout.write(`${service.binding} bound to ${service.service}.\n`);
  }
  for (const secret of report.secretBindings) {
    // Three states: created by this run, already there, or waiting on
    // a human. The value never appears — what was made and where it went is the whole useful report.
    if (secret.minted) {
      process.stdout.write(`${secret.binding} created. Reads ${secret.entry}.\n`);
    } else if (secret.bound) {
      process.stdout.write(`${secret.binding} reads ${secret.entry}.\n`);
    } else {
      // **`doctor`'s answer, not a second one.** This is the same finding that command reports from the
      // files afterwards, so it asks `storeEntryRemedy`, which is the whole answer, over the registry facts
      // doctor reads too, rather than telling an operator to hand-write a value `pithy secrets provision`
      // would generate:
      // the scope decides whether the command carries `--env`, and `isProvisionableSecret` decides which
      // of the two commands it is.
      const declared = options.registry[secret.secret];
      process.stdout.write(
        `${secret.binding} has no store entry yet. ${storeEntryRemedy([
          {
            secret: secret.secret,
            scope: declared?.scope ?? "environment",
            env: report.env,
            provisionable: declared !== undefined && isProvisionableSecret(secret.secret, declared),
          },
        ])}\n`,
      );
    }
  }
  for (const line of featureRunLines(report)) process.stdout.write(`${line}\n`);
  for (const row of report.hosts ?? []) process.stdout.write(`${summarizeKitDeploy(row)}\n`);
  for (const line of describeConfigs(report)) process.stdout.write(`${line}\n`);
  process.stdout.write(`Provisioned ${report.env}. ${options.seeded ? "Migrated and seeded." : "Migrated."}\n`);
  // Before `Done.`, because it is the part of the job this command did not do. See `pendingSecrets`.
  for (const line of pendingSecretLines(options.pending)) process.stdout.write(`${line}\n`);
  process.stdout.write(`${formatDone()}\n`);
}

/**
 * What `ownBindings` changed in this run: each entry that names nothing the Worker composes, each binding moved
 * to another resource under `--repoint`, and each Worker's own kit Worker. Nothing for a project that owns nothing.
 */
export function describeOwnership(report: Pick<ProvisionReport, "ownership" | "repoints" | "kitHosts">): string[] {
  const lines: string[] = [];
  for (const entry of report.ownership) {
    for (const binding of entry.unrecognized) {
      lines.push(
        `${entry.worker} lists ${binding} in ownBindings. Nothing it composes declares it, so it owns nothing.`,
      );
    }
  }
  for (const repoint of report.repoints) {
    lines.push(
      `${repoint.worker}'s ${repoint.binding} now points at ${repoint.next}. ${repoint.current} keeps its data.`,
    );
  }
  for (const host of report.kitHosts ?? []) {
    if (host.owner === undefined) continue;
    for (const worker of host.workers) {
      lines.push(
        `${worker}'s ${host.capability} jobs run on its own kit Worker, ${host.script}, which reads its database. ${commandName("deploy")} uploads it.`,
      );
    }
  }
  return lines;
}

/**
 * **A feature's run, in the lines only a feature run has:** the routes its stanzas gave up, and the `d1`
 * secrets its own manager accounted for — through `mintReportLines`, the renderer `pithy secrets provision`
 * prints the same pass with. Names, never a value. Nothing for a run that has neither.
 */
export function featureRunLines(report: ProvisionReport): string[] {
  const lines: string[] = [];
  for (const dropped of report.routesDropped ?? []) {
    lines.push(
      `${dropped.worker}: ${dropped.routes.join(", ")} not routed to this feature. A feature answers on its own workers.dev address.`,
    );
  }
  // A binding this feature could not make its own, named rather than left to be met at runtime.
  for (const gone of report.bindingsDropped ?? []) {
    lines.push(
      `${gone.worker}: ${gone.bindings.join(", ")} not bound. Each names a Worker outside this project, and a feature binds nothing it does not own.`,
    );
  }
  lines.push(...mintReportLines(report.featureSecrets ?? []));
  return lines;
}

/**
 * The `d1` secrets still pending after a feature run: the registry's list, less what the feature's own manager
 * accounted for. A run with no Secrets Store has no manager, and the registry's list is the shortfall.
 */
export function featurePendingSecrets(pending: PendingSecrets, report: ProvisionReport): PendingSecrets {
  const accounted = new Set((report.featureSecrets ?? []).map((secret) => secret.name));
  return { ...pending, names: pending.names.filter((name) => !accounted.has(name)) };
}

/**
 * `--env <name>`: an environment the project declares, whose ids are source.
 *
 * It takes the resolved {@link ProvisionMode} rather than a bare name, and hands it on to the deferred-
 * secrets report. There is one producer of the mode — `requireProvisionMode`, in `runProvision` — so
 * neither branch can report itself as the other and print the other's remedy.
 */
async function provisionDeclared(
  projectDir: string,
  mode: Extract<ProvisionMode, { kind: "environment" }>,
  options: ProvisionRunOptions,
): Promise<void> {
  const env = mode.env;
  const config = await loadProject(projectDir);
  // The declaration decides what may be provisioned. `--env live` on a project that never declared
  // `live` is refused here, naming the set it does have — rather than creating `<project>-live-db`
  // that nothing else in the CLI would ever look for again. It is also what closes `--env feature`:
  // that name is a legal stanza key and an illegal declaration, so no project can admit it.
  const environment = requireManagedEnvironment(env, loadProjectEnvironments(config));
  const interactive = mayPrompt(options.json);
  const project = requireProjectName(config);
  // The scope carries both the names and the stanza. There is no second argument to disagree with.
  const scope = environmentScope(project, environment);
  // Resolved once, read by the plan and by the run — so the two cannot name different Workers.
  const resolved = workerSetOnce(projectDir, scope.stanza);
  const workers = async (): Promise<ProvisionWorker[]> => provisionWorkers(await resolved());
  // Read from the root config this command already loaded, never from the shape of what it composes:
  // composing the control plane makes a Worker administrable by anybody, and only the project can say
  // that the client is itself. Read once, for the run and for its plan.
  const declared = { administersItself: administersItself(config) };
  if (options.dryRun) {
    // Before the confirmation, as `pithy seed --dry-run` is: a plan creates nothing, so there is nothing to agree to.
    // Not before the credentials: the run refuses without them before it creates anything, and a dry run makes
    // every refusal the run makes before it plans (`docs/CLI.md` §1.2). A plan the run would refuse is a
    // promise nobody can keep.
    const account = loadProjectCloudflare(config) ?? null;
    const provisioners = await requireProvisioners(account, environment);
    const capabilities = projectCapabilities(await resolved());
    const { report, plan } = await planProvision({
      projectDir,
      project,
      env: scope.stanza,
      account,
      provisioners,
      store: await buildStore(account),
      seed: options.seed,
      repoint: options.repoint === true,
      ...(config.seed?.productionEnvironments !== undefined
        ? { productionEnvironments: config.seed.productionEnvironments }
        : {}),
      run: async (seams) =>
        provisionEnvironment({
          projectDir: seams.projectDir,
          scope,
          capabilities,
          provisioners: seams.provisioners,
          resolveWorkers: async () => seams.workers(await workers()),
          ...(seams.store
            ? {
                secretBindings: storeBindings(
                  seams.store,
                  scope,
                  storeSecretMinter({ store: seams.store, environment: scope.stanza, audit: seams.audit }),
                ),
              }
            : {}),
          seedData: options.seed,
          ...declared,
          // A plan reports every repoint rather than refusing on the first, and says below whether the run would.
          repoint: true,
          migrate: seams.migrate,
          seed: seams.seed,
          audit: seams.audit,
        }),
    });
    writeReport(report, {
      json: options.json,
      seeded: options.seed,
      pending: deferredSecrets(capabilities, mode),
      registry: workerSecretRegistry(capabilities) ?? {},
      plan,
    });
    return;
  }
  const progress = provisionProgress(options);
  await assertProvisionConfirmed({
    env: environment,
    yes: options.yes,
    json: options.json,
    // The plan, before anyone agrees to it and before the first Cloudflare call. It is prose, so under
    // `--json` nothing is resolved for it and nothing is printed — `--events` included, whose stdout is records.
    ...(!options.json
      ? {
          announce: async () => {
            const plan = await provisionPlan({
              projectDir,
              project,
              scope,
              capabilities: projectCapabilities(await resolved()),
              workers: await workers(),
            });
            process.stdout.write(`${formatProvisionPlan(plan)}\n\n`);
          },
        }
      : {}),
    ...(options.confirm !== undefined ? { confirmPhrase: options.confirm } : {}),
    ...(interactive ? { prompt: confirmPrompt(environment) } : {}),
    ...(config.seed?.productionEnvironments !== undefined
      ? { productionEnvironments: config.seed.productionEnvironments }
      : {}),
  });

  const account = loadProjectCloudflare(config) ?? null;
  const provisioners = await requireProvisioners(account, environment);
  const capabilities = projectCapabilities(await resolved());
  const store = await buildStore(account);
  const audit = await buildAudit(projectDir, capabilities, account);
  // One record per run: filled by the minter in `secretBindings` below, read by the seed step.
  const minted = mintedThisRun();
  const report = await provisionEnvironment({
    projectDir,
    scope,
    capabilities,
    provisioners,
    // The Workers the plan named, not a second resolution that might disagree with it.
    resolveWorkers: workers,
    ...(progress ? { onProgress: progress } : {}),
    ...(store
      ? {
          secretBindings: storeBindings(
            store,
            scope,
            // A declared secret whose value is arbitrary is created here rather than printed as
            // homework. Absence is checked first, so an existing value is never replaced.
            // Remembered for this process's seed step, which runs only under `--seed`. What is
            // created here goes into a store the CLI cannot read back, so a fixture that must seal
            // something under one of these values has this run and no other.
            storeSecretMinter({ store, environment: scope.stanza, audit, minted }),
          ),
        }
      : {}),
    // Off unless asked. A declared environment already holds real rows; seeding one is `pithy seed`'s
    // job, with its own gate, and it must not be something provisioning did on the way past.
    seedData: options.seed,
    repoint: options.repoint === true,
    ...(config.seed?.productionEnvironments !== undefined
      ? { productionEnvironments: config.seed.productionEnvironments }
      : {}),
    // The read side of the record the minter above fills. Empty on a re-run, and empty when this project
    // reaches no Secrets Store at all — both of which are answers rather than faults.
    mintedThisRun: minted,
    ...declared,
    audit,
  });
  writeReport(report, {
    json: options.json,
    seeded: options.seed,
    pending: deferredSecrets(capabilities, mode),
    registry: workerSecretRegistry(capabilities) ?? {},
    streamed: progress !== undefined && !options.json,
    ...(await provisionNextEntry(report, { json: options.json, account })),
  });
}

/**
 * `--feature`: this branch's own environment, whose ids are a build artifact.
 *
 * **No confirmation gate, and that is not an omission.** A feature environment is created per pull
 * request and destroyed on merge; requiring the phrase that protects production would put it in every
 * pipeline, which is exactly how a gate stops meaning anything. It also always seeds — a feature
 * environment is created empty and useless without fixtures — so `--seed` has nothing to add to it.
 */
async function provisionBranch(
  projectDir: string,
  mode: Extract<ProvisionMode, { kind: "feature" }>,
  options: ProvisionRunOptions,
): Promise<void> {
  const { identity, capabilities } = await branchIdentity(projectDir);
  // The same declaration, from the same file, for the environment that needs it most: a feature's stanza
  // is regenerated on every run, so a hand-written entry never survives to the deploy.
  const selfAdministering = administersItself(await loadProject(projectDir));
  const scope = featureScope(identity);
  const resolved = workerSetOnce(projectDir, scope.stanza);
  const workers = async (): Promise<ProvisionWorker[]> => provisionWorkers(await resolved());
  if (options.dryRun) {
    const account = await projectCloudflareAccount(projectDir);
    // The run's own refusal, in the run's words, before anything is planned (`docs/CLI.md` §1.2).
    const provisioners = await requireProvisioners(account, "a feature environment");
    const store = await buildStore(account);
    const { report, plan } = await planProvision({
      projectDir,
      project: identity.project,
      env: scope.stanza,
      account,
      provisioners,
      store,
      // A feature is always seeded, as the run always seeds it.
      seed: true,
      run: async (seams) =>
        provisionFeature({
          ...(options.caller === undefined ? {} : { caller: options.caller }),
          projectDir: seams.projectDir,
          capabilities,
          ...(seams.store ? { store: seams.store } : {}),
          identity,
          provisioners: seams.provisioners,
          administersItself: selfAdministering,
          resolveWorkers: async () => seams.workers(await workers()),
          // A read — the address each generated stanza is stamped with.
          workersSubdomain: accountWorkersSubdomain(account),
          migrate: seams.migrate,
          seed: seams.seed,
          audit: seams.audit,
        }),
    });
    // Every Worker's own composition: one may need a kit host that another's config of the same capability does not.
    const composed = (await workers()).flatMap((worker) => worker.capabilities);
    const hosts = plannedFeatureHosts(identity, composed, { store: store !== null });
    writeReport(report, {
      json: options.json,
      seeded: true,
      pending: featurePendingSecrets(deferredSecrets(capabilities, mode), report),
      registry: workerSecretRegistry(capabilities) ?? {},
      plan: { ...plan, resources: [...plan.resources, ...hosts.resources], notes: [...hosts.notes, ...plan.notes] },
    });
    return;
  }
  const progress = provisionProgress(options);
  // No confirmation gate here — a feature environment is created per pull request, so there is no prompt
  // to hang the plan off. It goes where the confirmation's would: before the first Cloudflare call. Prose,
  // so never under `--json`, `--events` included.
  if (!options.json) {
    const plan = await provisionPlan({
      projectDir,
      project: identity.project,
      scope,
      capabilities,
      workers: await workers(),
    });
    process.stdout.write(`${formatProvisionPlan(plan)}\n\n`);
  }
  const account = await projectCloudflareAccount(projectDir);
  const provisioners = await requireProvisioners(account, "a feature environment");
  const store = await buildStore(account);
  const audit = await buildAudit(projectDir, capabilities, account);
  const infrastructure = store ? await featureSecretsInfrastructure(account, identity, audit) : null;
  const indexes = await featureIndexSeam(projectDir, account, identity.project);
  const report = await provisionFeature({
    ...(options.caller === undefined ? {} : { caller: options.caller }),
    projectDir,
    capabilities,
    ...(store ? { store } : {}),
    identity,
    provisioners,
    administersItself: selfAdministering,
    resolveWorkers: workers,
    // How each Worker's generated stanza learns the `workers.dev` origin it answers on.
    workersSubdomain: accountWorkersSubdomain(account),
    // The feature's own manager token, master key and manager — the path a declared environment's take.
    ...(infrastructure ? infrastructure : {}),
    // The Vectorize indexes a feature's hosts bind, created as `pithy vector provision` creates them.
    ...(indexes ? { indexes } : {}),
    // Every kit host the feature composes, through the same resolver and gated deploy `pithy deploy` ships a
    // declared environment's with, and named for this feature.
    deployHosts: () =>
      deployKitWorkers({
        projectDir,
        project: identity.project,
        env: scope.stanza,
        account,
        feature: identity,
        ...(store ? { ids: { storeId: store.storeId } } : {}),
        // What the host gate follows a bound id to: the feature's own, asked of the account by name.
        featureOwned: (feature, composed, owners) => featureOwnedIds(provisioners, feature, composed, owners),
        audit,
      }),
    ...(progress ? { onProgress: progress } : {}),
    audit,
  });
  writeReport(report, {
    json: options.json,
    seeded: true,
    pending: featurePendingSecrets(deferredSecrets(capabilities, mode), report),
    registry: workerSecretRegistry(capabilities) ?? {},
    streamed: progress !== undefined && !options.json,
    ...(await provisionNextEntry(report, { json: options.json, account })),
  });
}

/**
 * The command body, exported so the mode gate can be tested against a directory that is not a project.
 *
 * Throws `PithyError`; the citty wrapper below is what reports and exits.
 */
export async function runProvision(options: ProvisionRunOptions): Promise<void> {
  // First, before the working directory is read, before a config is loaded, and before any Cloudflare
  // client exists. A run that named no environment or two is a mistake in the command line, and it gets
  // an answer about the command line.
  const mode = requireProvisionMode(options);
  if (mode.kind === "feature" && options.repoint === true) {
    // A feature's stanza is regenerated on every run, so there is nothing in it to repoint.
    throw new ValidationError({
      message: "--repoint is for --env. A feature's stanza is rewritten on every run.",
      action: "Drop --repoint.",
    });
  }
  const projectDir = options.projectDir ?? process.cwd();
  if (mode.kind === "feature") return provisionBranch(projectDir, mode, options);
  return provisionDeclared(projectDir, mode, options);
}

const Worker = z.string().describe("The Worker's own deploy name — its `wrangler.jsonc` `name`.");

/** One resource, as `resources` lists it and as an `--events` record settles it. */
const ProvisionedResourceRow = FeatureResource.extend({
  created: z.boolean().describe("Whether this run created it; `false` when an existing one was adopted."),
  workers: z
    .array(Worker)
    .describe("The Workers whose stanza it is written into: every Worker sharing it, or the one that owns it."),
}).describe("One resource.");

/**
 * `pithy provision --json --events`: one record per step, before the report closes the stream. A
 * resource starts with its `binding` and `kind` and settles with its row as `resource`; a feature's kit
 * Worker settles with its row as `kit`; a migration or a seed set starts with only `what`.
 */
const ProvisionEvents = eventsRecord("provision", {
  start: {
    binding: z.string().describe("The binding the resource backs."),
    kind: FeatureResource.shape.kind,
  },
  settled: {
    resource: ProvisionedResourceRow.describe("The resource that settled, as `resources` lists it."),
    kit: KitWorkerDeploy.describe("`--feature`: the kit Worker that settled, as `hosts` lists it."),
  },
});

/** `pithy provision --json`, for both modes. `docs/commands/provision.md`. */
const ProvisionPayload = z
  .object({
    command: z.literal("provision").describe('`"provision"`. The same for both modes.'),
    env: z.string().describe("The environment provisioned — a declared name, or `feature`."),
    resources: z.array(ProvisionedResourceRow).describe("Every resource, in provision order."),
    workers: z
      .array(
        z
          .object({
            worker: Worker,
            name: z.string().describe("The scoped script name written into the environment's stanza."),
          })
          .describe("One Worker."),
      )
      .describe("Each Worker and the script name it deploys under in this environment."),
    services: z
      .array(
        z
          .object({
            binding: z.string().describe("The binding name."),
            service: z.string().describe("The script the binding was retargeted at."),
          })
          .describe("One service binding."),
      )
      .describe("Each `service` binding and the Worker it now targets."),
    secretBindings: z
      .array(
        z
          .object({
            secret: z.string().describe("The secret's registry key."),
            binding: z.string().describe("The Worker binding it is read through."),
            entry: z.string().describe("The Secrets Store entry it resolves to in this environment."),
            bound: z.boolean().describe("Whether the entry exists and the binding was written."),
            minted: z.boolean().describe("Whether this run created the value."),
          })
          .describe("One `cf-secrets-store` secret."),
      )
      .describe("Every `cf-secrets-store` secret this environment declares."),
    declined: z
      .array(
        z
          .looseObject({
            state: z.enum(["read", "invalid"]).describe("Whether that Worker's declaration parsed."),
            worker: Worker,
            problem: z.string().optional().describe("`invalid` only: what is wrong with the declaration."),
            declines: z
              .array(
                z
                  .looseObject({
                    state: z
                      .enum(["honored", "required", "undeclinable", "unrecognized"])
                      .describe("Only `honored` left something out."),
                    name: z.string().describe("The binding name, as written."),
                    reason: z.string().describe("The adopter's own reason, verbatim."),
                  })
                  .describe("One declaration entry, resolved."),
              )
              .optional()
              .describe("`read` only: every entry in that Worker's declaration."),
          })
          .describe("One Worker's `declinedBindings`."),
      )
      .describe("One entry per Worker whose `declinedBindings` has something to say."),
    ownership: z
      .array(
        z
          .object({
            worker: Worker,
            owned: z.array(z.string().describe("A binding.")).describe("The bindings it owns a resource for."),
            unrecognized: z
              .array(z.string().describe("A binding."))
              .describe("Entries naming no D1, KV, R2 or queue binding the Worker composes. They own nothing."),
          })
          .describe("One Worker's `ownBindings`."),
      )
      .describe("One entry per Worker that lists `ownBindings`."),
    repoints: z
      .array(
        z
          .object({
            worker: Worker,
            binding: z.string().describe("The binding."),
            kind: FeatureResource.shape.kind,
            current: z.string().describe("The resource the stanza pointed at, by name."),
            next: z.string().describe("The resource it points at now. The current one keeps its data."),
          })
          .describe("One binding moved to another resource."),
      )
      .describe("`--env --repoint` only: each binding whose stanza pointed at another resource and now points here."),
    manifestFaults: z.array(ManifestFault).describe("Installed packages whose manifest is present and unusable."),
    configs: z
      .array(
        z
          .object({
            worker: Worker,
            path: z.string().describe("The file written, relative to the project root."),
            ids: z.number().int().describe("How many binding ids landed in it."),
          })
          .describe("One file the ids were written into."),
      )
      .describe("Where the ids were written, one entry per Worker."),
    committed: z.boolean().describe("Whether those files are committed: `true` for `--env`, `false` for `--feature`."),
    featureSecrets: z
      .array(MintedSecret)
      .optional()
      .describe("`--feature` with a Secrets Store only: each `d1` secret the feature's own manager accounted for."),
    hosts: z
      .array(KitWorkerDeploy)
      .optional()
      .describe("`--feature` only: every kit Worker the feature stood up for itself."),
    kitHosts: z
      .array(
        z
          .object({
            capability: z.string().describe("The capability that owns the kit Worker."),
            owner: z
              .string()
              .optional()
              .describe(
                "The apps/<owner> Worker this is the own kit Worker of, because it owns a binding the kit Worker binds. Absent for the shared one.",
              ),
            script: z.string().describe("The kit Worker's script name in this environment."),
            workers: z.array(Worker).describe("The Workers whose Workflow bindings now reach it."),
          })
          .describe("One kit Worker the Workers' Workflow bindings reach."),
      )
      .optional()
      .describe("`--env` only: each kit Worker the Workers' Workflow bindings reach. `pithy deploy` uploads them."),
    routesDropped: z
      .array(
        z
          .object({
            worker: Worker,
            routes: z.array(z.string().describe("A route pattern.")).describe("The patterns given up."),
          })
          .describe("One Worker's dropped routes."),
      )
      .optional()
      .describe("`--feature` only, and only when there were any: route patterns the feature stanza gave up."),
    bindingsDropped: z
      .array(
        z
          .object({
            worker: Worker,
            bindings: z.array(z.string().describe("A binding.")).describe("The bindings given up."),
          })
          .describe("One Worker's dropped bindings."),
      )
      .optional()
      .describe("`--feature` only, and only when there were any: bindings naming a script this project does not own."),
    pendingSecrets: z
      .array(z.string().describe("A secret's name."))
      .describe("The `d1` secrets this run declares and did not create."),
    pendingSecretsRemedy: z
      .string()
      .nullable()
      .describe(
        "What does create them: the command, or — for `pithy secrets provision`, which runs against every environment, production included — a person's decision said as one sentence.",
      ),
    dryRun: z
      .boolean()
      .describe(
        "Whether this was `--dry-run`. Nothing was created, written or migrated when it is `true`, and a resource the run would create carries a placeholder `id`.",
      ),
    plan: PlanKey,
    next: NextKey,
  })
  .describe("What `pithy provision` created, adopted and wrote, or under `--dry-run` would.");

export default withContract(
  defineCommand({
    meta: {
      name: "provision",
      description: "Create an environment's own Cloudflare resources, wire them into each Worker, then migrate",
    },
    args: {
      env: { type: "string", description: "The declared environment to provision" },
      feature: { type: "boolean", default: false, description: "Provision this branch's own environment instead" },
      yes: { type: "boolean", default: false, description: "Confirm that this creates real Cloudflare resources" },
      confirm: {
        type: "string",
        description: 'Unlock a production environment non-interactively: "yes, i really want to provision <env>"',
      },
      seed: {
        type: "boolean",
        default: false,
        description: "With --env: also load seed fixtures once the schema is up",
      },
      repoint: {
        type: "boolean",
        default: false,
        description: "With --env: point a binding at the resource this run names, where its stanza holds another",
      },
      "dry-run": DRY_RUN_ARG,
      json: { type: "boolean", default: false, description: "Machine-readable output" },
      events: EVENTS_ARG,
    },
    run: ({ args }) =>
      withErrorReporting(
        args.json,
        () =>
          runProvision({
            caller: callerOf("provision", args),
            env: args.env,
            feature: args.feature,
            yes: args.yes,
            confirm: args.confirm,
            seed: args.seed,
            json: args.json,
            events: args.json && args.events,
            dryRun: args["dry-run"],
            repoint: args.repoint,
          }),
        eventsOption("provision", args),
      ),
  }),
  {
    output: "document",
    // 3: a kit Worker's `outcome`, in `hosts`, takes `deleted`.
    schemaVersion: 3,
    payload: ProvisionPayload,
    events: ProvisionEvents,
    mutates: true,
    // Adopting: a resource of the right name is taken up rather than duplicated.
    idempotent: true,
    needsNetwork: true,
    flagGroups: [
      {
        kind: "exactlyOne",
        flags: ["--env", "--feature"],
        rule: "Pass either --env or --feature: exactly one says which environment to provision.",
      },
      EVENTS_NEED_JSON,
      { kind: "requires", flag: "--repoint", needs: ["--env"], any: false, rule: "--repoint needs --env." },
    ],
  },
);
