// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { commandName, pithyCommand } from "@pithy-sh/core/src/cli/command";
import { ValidationError } from "@pithy-sh/core/src/error/pithyError";
import { FEATURE_ENVIRONMENT, LOCAL_ENVIRONMENT } from "@pithy-sh/core/src/naming/environment";
import type { FeatureIdentity } from "@pithy-sh/core/src/naming/feature";
import { defineCommand } from "citty";
import { z } from "zod";
import { createProjectCliAudit } from "../audit/cliAudit";
import { type CloudflareAccountSelection, cloudflareEnv } from "../cloudflare/config";
import { withContract } from "../contract/commandContract";
import { EVENTS_ARG, EVENTS_NEED_JSON, eventsOption, eventsRecord } from "../contract/events";
import { dashboardOfferLine, dashboardOffers } from "../dashboard/deployOffer";
import { branchIdentityWithoutWorkers } from "../feature/identity";
import { assertProjectDeclaresNoFeatureIds } from "../feature/ratelimits";
import { assertLakehousesDeployable } from "../lakehouse/project";
import { assertSnappyAliasesDeployable } from "../lakehouse/snappyAlias";
import { establishedPending } from "../migrations/pendingCount";
import { planMigrateProject, readProjectLedger } from "../migrations/run";
import { DRY_RUN_ARG, PlanKey, planText } from "../plan/plan";
import { type DeployPrivacy, deployPrivacy, unverifiableGateLine } from "../privacy/deployGate";
import { accountVarsReader, accountVarWriter } from "../project/accountVars";
import { assertAttestationDeployable } from "../project/attestationMode";
import { loadProject, loadProjectEnvironments, projectCloudflareAccount, requireProjectName } from "../project/config";
import {
  deployFailureExit,
  deployProject,
  deployVerificationFailed,
  pendingWarning,
  type WorkerDeploy,
} from "../project/deploy";
import {
  deployKitWorkers,
  type KitDeployReport,
  KitWorkerDeploy,
  kitDeployFailed,
  summarizeKitProblem,
} from "../project/deployKit";
import { type DeployPlanInput, deployPlan, deployPlanExit, readPendingForPlan } from "../project/deployPlan";
import { assertOriginsDeclared } from "../project/domains";
import { optionalEnvArg, requireEnvironment, requireManagedEnvironment } from "../project/environment";
import { assertRouteTablesDeployable } from "../project/routeTables";
import { bindsKitWorker } from "../project/workerBind";
import { assertWorkflowsBound } from "../project/workflows";
import { assertEnvironmentProvisioned } from "../provision/unprovisioned";
import { EXIT } from "../terminal/exitClass";
import { deployNext, NextKey, OffersKey } from "../terminal/nextSteps";
import { formatDone, formatJsonLine, withErrorReporting } from "../terminal/output";

/**
 * How many migrations are unapplied for the target env — best-effort, never blocking. Deploy and
 * migrate are orthogonal (deploy never migrates), so a config that can't load or a database it can't
 * reach yields `undefined` (no warning) rather than failing the deploy.
 *
 * Deploy ships every Worker, so the count does too — it fans out over `apps/*` exactly as `pithy migrate`
 * would. The warning is about the project's schema being behind, and a table any Worker owns is one this
 * deploy's code may read.
 *
 * **Best-effort is not unattributed.** The count reaches a remote D1 for any `--env`, so it takes the
 * same account the deploy beside it does. Omitting it resolved `<config>/cloudflare.json` while the
 * deploy resolved the project's named account — one command, one run, two tenants, and a number about
 * somebody else's schema printed as though it were this project's.
 */
async function pendingFor(
  projectDir: string,
  env: string,
  account: CloudflareAccountSelection | null,
): Promise<number | undefined> {
  try {
    // Only the pending half here. A drifted ledger is a fault `pithy doctor` names and `pithy migrate`
    // refuses on, and deploy never migrates — it reports how far the schema is behind, which stays a
    // truthful number either way.
    const ledger = await readProjectLedger({ projectDir, env, account });
    // A partial read still warns, and the number it warns with is the one it established. A sum
    // over the databases that answered can only understate how far behind the project is, so it never
    // raises a false alarm — and this line is warn-only. Which database went unread is `pithy doctor`'s
    // sentence to say, in the report whose job is naming faults.
    return establishedPending(ledger);
  } catch {
    return undefined;
  }
}

/**
 * The audit emitter for `pithy deploy`. Shipping code to an environment is exactly the kind of action
 * an audit trail exists for, so every worker deploy — success or failure — is recorded when the project
 * has audit wired. A bare `pithy deploy` (no `--env`) still targets the project's own app database, the
 * same one `dev` reads (see `resolveAuditDatabaseId`), so the fallback lines up with the real target.
 */
async function buildAudit(projectDir: string, env: string, account: CloudflareAccountSelection | null) {
  const vars = cloudflareEnv({ account });
  // `audit` composed by any Worker means the project has a trail; deploy spans them all. Here `env` really
  // is the environment acted on, so it is also the recorded origin.
  return createProjectCliAudit({
    projectDir,
    accountId: vars.CLOUDFLARE_ACCOUNT_ID,
    apiToken: vars.CLOUDFLARE_API_TOKEN,
    env,
    actedOn: env,
  });
}

/**
 * **Which halves of the project this run ships.**
 *
 * No selector means both, because a deploy is a deploy: the project's Workers are the ones under
 * `apps/` *and* one per composed capability that owns Workflows. Naming one narrows to it; naming
 * both is the same as naming neither, spelled out.
 *
 * The two are separate steps rather than one list, and that is what CI wanted: separate exit codes,
 * separate logs, and a failure that says which half broke.
 */
export function deploySelection(args: { apps: boolean; kit: boolean }): { apps: boolean; kit: boolean } {
  if (!args.apps && !args.kit) return { apps: true, kit: true };
  return { apps: args.apps, kit: args.kit };
}

/**
 * Refuse the flag combinations that could only ever be misunderstandings.
 *
 * **`--kit` with no `--env`.** A kit Worker is deployed per environment, always: its configuration is stamped
 * into its vars, so `<project>-staging-email` and `<project>-prod-email` are separate Workers and there is no
 * top-level stanza to fall back on. A bare `pithy deploy` is not refused here: its kit half says it needed an
 * environment, because asking for both halves and getting one is a different fact from asking for the kit half
 * by name and getting silence. It is refused elsewhere, by `assertEnvironmentProvisioned`, whenever the
 * top-level stanza has a D1 or KV binding with no id.
 *
 * **`--kit` with `--env dev`.** There is no deployed kit Worker in `dev`: it runs locally under `pithy dev`. So
 * a run narrowed to the kit half in `dev` has nothing to do. `pithy deploy --env dev` is not refused here: its
 * kit half says the Workers are local.
 *
 * **`--force` is refused nowhere.** Every Worker a deploy ships is gated, the adopter's by a hash of its bundle
 * and the kit's by its stamp, so there is always a stamp for it to override.
 *
 * **Each is asked of {@link deploySelection}, not of the raw flags.** `--apps --kit` is the same selection as
 * naming neither.
 */
export function assertDeployFlags(args: { apps: boolean; kit: boolean; force: boolean; env?: string }): void {
  const selection = deploySelection(args);
  // Narrowed *to* the kit half, which `--apps --kit` is not, because naming both narrows nothing.
  if (!(selection.kit && !selection.apps)) return;
  if (args.env === undefined) {
    throw new ValidationError({
      message: "--kit needs an environment.",
      action: "Add --env staging or --env prod.",
      detail: "A kit Worker's configuration is stamped into its vars at deploy time, so it is per environment.",
    });
  }
  if (args.env === LOCAL_ENVIRONMENT) {
    throw new ValidationError({
      message: "--kit has nothing to deploy in dev.",
      action: `Run ${pithyCommand("dev")} to run the kit's Workers locally, or pass --env staging or --env prod.`,
      detail: `A kit Worker in dev is materialized under .wrangler/pithy/hosts and run by ${commandName("dev")}, never deployed.`,
    });
  }
}

/**
 * The `--env` a deploy may name: none, `dev` (the top-level stanza), `feature` (a branch's generated one), or
 * one the root `pithy.config.ts` declares. Anything else is refused as the usage error it is, exit 2,
 * naming the declared set — rather than reaching `wrangler deploy --env qa`, which failed every Worker on a
 * stanza nobody wrote and exited 1 as that many separate failures.
 */
export async function requireDeployEnvironment(
  value: string | undefined,
  declared: () => Promise<readonly string[]>,
): Promise<string | undefined> {
  if (value === undefined) return undefined;
  const env = requireEnvironment(value);
  // Asked for only here, so a bare or a dev deploy reads no project it did not read before.
  if (env === LOCAL_ENVIRONMENT || env === FEATURE_ENVIRONMENT) return env;
  return requireManagedEnvironment(env, await declared());
}

/** The line a bare `pithy deploy` prints instead of deploying kit Workers it has no environment for. */
const NO_ENV_FOR_KIT =
  "No --env, so the kit's Workers were not deployed. They are per environment — pass --env to ship them.";

/**
 * The line `pithy deploy --env dev` prints in its place.
 *
 * **Not a failure, and not silence.** `dev` is the local environment: a capability's Worker is
 * materialized under `.wrangler/pithy/hosts/` and run by `pithy dev`, there is no deployed
 * `<project>-dev-email` for a stamp to gate, and `resolveWorkerAddress` answers `null` for `dev`
 * because a local run has no public address. Left to the kit half, every host was skipped for having
 * no `dev` address and an all-skipped run failed the command — so `pithy deploy --env dev` exited 1
 * every time, while `--env dev` was documented and offered by this command's own action lines.
 */
const KIT_IS_LOCAL_IN_DEV = `In dev the kit's Workers run locally under ${commandName("dev")}, so none were deployed.`;

/** One Worker under `apps/`, as the payload lists it and as an `--events` record settles it. */
const DeployedWorker = z
  .object({
    name: z.string().describe("The Worker's name."),
    ok: z
      .boolean()
      .describe(
        "Whether `wrangler deploy` succeeded for it. Under `--dry-run`, whether `wrangler deploy --dry-run` accepted its bundle.",
      ),
    versionId: z.string().optional().describe("The deployed version id, when wrangler printed one."),
    url: z.string().optional().describe("The Worker's public URL, when wrangler printed one."),
    built: z.boolean().optional().describe("Whether its UI build succeeded. Absent when it declares no UI."),
    outcome: z
      .enum(["deployed", "unchanged"])
      .optional()
      .describe(
        "`deployed` — wrangler uploaded it. `unchanged` — its live stamp matched this bundle and configuration, so nothing was uploaded. Under `--dry-run`, what the deploy would do. Absent on a failure.",
      ),
    reason: z.string().optional().describe("Why the outcome is what it is, in one sentence. Absent on a failure."),
    error: z.string().optional().describe("Why it failed. Present only when `ok` is false."),
    exit: z
      .number()
      .int()
      .optional()
      .describe(
        "The exit a classified failure carries: `3` when Cloudflare refused the credentials or wrangler would not start after an earlier Worker already had a row. Absent on an ordinary failure.",
      ),
    verification: z
      .enum(["verified", "mismatch", "inconclusive", "unreachable"])
      .optional()
      .describe("What probing the declared domain found. `mismatch` and `unreachable` fail the run."),
    verificationDetail: z.string().optional().describe("The one line behind `verification`."),
  })
  .describe("One Worker under `apps/`.");

/**
 * `pithy deploy --json --events`: one record per step, before the payload closes the stream. A Worker
 * under `apps/` settles with its row as `worker`, a kit Worker with its row as `kit`.
 */
const DeployEvents = eventsRecord("deploy", {
  settled: {
    worker: DeployedWorker.describe("The row of the Worker under `apps/` that settled, as `workers` lists it."),
    kit: KitWorkerDeploy.describe("The row of the kit Worker that settled, as `kit` lists it."),
  },
});

/** What a deploy attested about privacy: the declared classes, and the console gate's verdict. */
const DeployedPrivacy = z
  .object({
    declared: z
      .array(z.string().describe("A class name."))
      .describe("The classes the root `pithy.config.ts` declares. Empty when it declares none."),
    consoleGate: z
      .enum(["enforced", "unverifiable", "not_required"])
      .describe(
        "`enforced`, `unverifiable` (no linter config Pithy could read — deployed, and reported as unverified), or `not_required` (no class declared). A gate that is off refuses the deploy instead.",
      ),
    reason: z.string().nullable().describe("Why the gate is `unverifiable`, in one sentence. Null otherwise."),
  })
  .describe("The privacy attestation this deploy wrote into each Worker as `PITHY_PRIVACY`.");

/** The payload's view of a deploy's privacy attestation. */
function privacyView(privacy: DeployPrivacy | undefined): z.output<typeof DeployedPrivacy> | null {
  if (!privacy) return null;
  const { classes, consoleGate, reason } = privacy.attestation;
  return { declared: classes, consoleGate, reason };
}

/** `pithy deploy --json`: what each half shipped. `docs/commands/deploy.md`. */
const DeployPayload = z
  .object({
    command: z.literal("deploy").describe('`"deploy"`.'),
    env: z
      .string()
      .nullable()
      .describe("The environment deployed, or `null` for a bare deploy of each top-level stanza."),
    pendingMigrations: z
      .number()
      .int()
      .nullable()
      .describe(
        "Migrations the environment's databases have not applied, or `null` when it was not counted. Under `--dry-run`, the number `plan.notes` names.",
      ),
    workers: z.array(DeployedWorker).describe("The adopter's Workers. Empty when `--kit` narrowed the run."),
    kit: z
      .array(KitWorkerDeploy)
      .nullable()
      .describe(
        "The kit's Workers, or `null` when the kit half did not run. Under `--dry-run`, a Worker that would upload is in `plan.resources` instead, and one that would be deleted in `plan.deletions`.",
      ),
    kitProblems: z
      .array(z.string().describe("One problem."))
      .nullable()
      .describe("What stopped the kit half knowing its set. Non-empty fails the run. `null` when it did not run."),
    dryRun: z.boolean().describe("Whether this was `--dry-run`. Nothing was uploaded when it is `true`."),
    privacy: DeployedPrivacy.nullable()
      .optional()
      .describe(
        "What this deploy attested about privacy into each Worker under `apps/`, or `null` when that half did not run.",
      ),
    plan: PlanKey,
    next: NextKey,
    offers: OffersKey,
  })
  .describe("What `pithy deploy` shipped, or under `--dry-run` would.");

export default withContract(
  defineCommand({
    meta: { name: "deploy", description: "Deploy to Cloudflare Workers" },
    args: {
      env: optionalEnvArg("Target environment (omit for each worker's top-level config)"),
      apps: { type: "boolean", default: false, description: "Deploy only the Workers under apps/" },
      kit: { type: "boolean", default: false, description: "Deploy only the kit's Workers" },
      force: { type: "boolean", default: false, description: "Deploy every Worker, changed or not" },
      "dry-run": DRY_RUN_ARG,
      json: { type: "boolean", default: false, description: "Machine-readable output" },
      events: EVENTS_ARG,
    },
    run: ({ args }) =>
      withErrorReporting(
        args.json,
        async () => {
          // Optional here, and only here: a bare `pithy deploy` ships each worker's top-level stanza, which
          // is not an environment at all. A value that *is* given is held to the same rule as everywhere else.
          const projectDir = process.cwd();
          const env = await requireDeployEnvironment(args.env, async () =>
            loadProjectEnvironments(await loadProject(projectDir)),
          );
          assertDeployFlags(args);
          const selection = deploySelection(args);
          // **A rate-limit namespace in the feature range is nobody's to declare**, for any selection and any
          // environment: a feature of any project in the account can be allocated it, and the two would share counters.
          await assertProjectDeclaresNoFeatureIds(projectDir);

          // The three gates below are about the **adopter's** Workers: their bindings, their declared
          // origins, their Workflow stanzas. `--kit` touches nothing under `apps/`, so it is not held to
          // them — a kit Worker whose resources are missing is reported as a skipped row naming the
          // provisioning command, which is the finer-grained answer to the same question.
          const gateApps = selection.apps && env !== undefined;
          // The migration warning only makes sense against a concrete remote target. A bare `pithy deploy`
          // ships each worker's top-level config, whose deployed schema is not the local dev D1 — so skip the
          // check (and its REST round trip) unless an `--env` names the environment being deployed.
          // The account first, before anything resolves a credential. It is read from the project's own
          // config and passed to every step below, rather than left to whatever a later load happens to
          // publish — a deploy that authenticates against the wrong tenant succeeds, and says nothing.
          // Refuse before anything is built or spawned. A binding with no id fails *inside* wrangler, on a
          // field the adopter never wrote, after `init`, `add`, `migrate` and `dev` have all succeeded —
          // and with no hint that provisioning was a step they had missed.
          //
          // **For every deploy of `apps/`, a bare one included.** This read `gateApps && env`, on the
          // reasoning that a bare deploy ships the top-level stanza "whose ids `pithy dev` resolves from
          // Miniflare". That is exactly why it must be read: those are `database_name`s with no id, the shape
          // wrangler's default provisioning *created* databases from. The same read skipped `--env dev`, which
          // looked for an `env.dev` no project may declare. The deploy's argv now creates nothing either way;
          // this is what says so in a sentence instead of in wrangler's stderr.
          // The project's production policy decides only whether the refusal can name a `fix`: production is
          // provisioned with a person's `--confirm` phrase, so it gets none.
          //
          // **A dry run makes this refusal, and the two below, exactly as the deploy would.** A plan for a
          // deploy that would be refused is a promise nobody can keep, so under `--json` the answer is the one
          // error line with its exit class and `fix`, never a plan beside an exit code it does not explain.
          if (selection.apps) {
            const { seed } = await loadProject(projectDir);
            await assertEnvironmentProvisioned(projectDir, env, seed?.productionEnvironments);
          }
          // **The console gate: a project that declared a privacy class does not ship with `console`
          // open.** Read once, for the Workers under `apps/` — the kit's carry no adopter code — and before
          // anything is built, so it is the project's one refusal rather than a failed row per Worker. A gate
          // Pithy cannot read deploys, and says so before the first upload.
          const privacy = selection.apps
            ? await deployPrivacy({ projectDir, config: await loadProject(projectDir) })
            : undefined;
          // And the other half of "is this environment ready to be real": does its config name every origin
          // it will answer on. Refused here for the same reason the binding check is — deploy knows
          // the environment and the config, and this is the last moment before a staging Worker starts
          // emailing real users magic links into production. Beside it rather than inside it because the two
          // are different questions with different fixes; `assertOriginsDeclared` exempts a feature
          // environment itself, which has no declared domain by design.
          if (gateApps && env) await assertOriginsDeclared(projectDir, env);
          // And the third half of it, on the same evidence and at the same moment: does this environment's
          // stanza bind what its Workers' app capabilities declare? `reconcileAppWorkflows` writes
          // that table and `pithy worker sync` is its only caller, so an adopter who declared a job and
          // never ran it shipped a Worker with no `workflows` entry and no `triggers.crons` — the binding
          // fails on the first request, and the cron simply never fires and says nothing at all. Beside the
          // origins gate rather than inside it for the same reason that one is beside the binding gate: a
          // different question with a different fix, and a feature environment is exempt from this one too.
          if (gateApps && env) await assertWorkflowsBound(projectDir, env);
          // And a production environment whose auth sets attestation to test. The Worker accepts the test assertion
          // only in dev, staging or feature; this refuses the configuration before it ships.
          if (gateApps && env) await assertAttestationDeployable(projectDir, env);
          // And a route table the Worker itself would refuse once it reads it: a capability's routes load on first
          // use, so a wrong MCP tool declaration is refused when the table is read, never at startup. Read here, for
          // every deploy of `apps/`, so it refuses the deploy rather than every MCP request after it.
          if (selection.apps) await assertRouteTablesDeployable(projectDir, env ?? LOCAL_ENVIRONMENT);
          // And a Worker whose lakehouse schedules saved queries with no `hysnappy` alias: its first scheduled run
          // would fail to load icebird, in a Workflow nobody watches. `pithy worker sync` writes it.
          if (selection.apps) await assertSnappyAliasesDeployable(projectDir, env ?? LOCAL_ENVIRONMENT);
          // And Workers that compose one lakehouse differently: two ticks declaring different schedules in code rewrite the
          // shared schedule rows to their own cadence on every tick, and the windows between are never run.
          if (selection.apps) await assertLakehousesDeployable(projectDir, env ?? LOCAL_ENVIRONMENT);

          const account = await projectCloudflareAccount(projectDir);
          // **The account is settled here, before anything best-effort runs.** `pendingFor` swallows
          // every failure on purpose — a database it cannot reach costs a warning line, not the deploy — and
          // a pin the credentials contradict is not a reachability failure. Swallowed, it becomes
          // `pendingMigrations: null`: an absence that reads as a fact. `cloudflareEnv` refuses it in the one
          // sentence `pithy doctor` already reads out. A *missing* pair still passes, because `wrangler
          // deploy` authenticates on its own OAuth login and always could.
          cloudflareEnv({ account });
          if (args["dry-run"]) {
            await planDeploy({ projectDir, env, account, selection, force: args.force, json: args.json, privacy });
            return;
          }
          const pending = env ? await pendingFor(projectDir, env, account) : undefined;
          const audit = await buildAudit(projectDir, env ?? "dev", account);

          // **Before the uploads, not after them.** The count is about the schema this deploy is
          // shipping code against, so it is worth reading before the first Worker goes up rather than in a
          // block underneath the last one — and it is the first thing this command has ever printed, which
          // is what tells an operator the run is alive. `--json` still writes one line and nothing else.
          const warning = env && !args.json ? pendingWarning(pending, env) : undefined;
          if (warning) process.stdout.write(`${warning}\n`);
          const unverified = privacy && !args.json ? unverifiableGateLine(privacy) : undefined;
          if (unverified) process.stdout.write(`${unverified}\n`);

          // **The kit's Workers, gated.** Separately from the adopter's, so CI reads two exit-worthy facts rather
          // than one. `dev` is not a target here at all — see {@link KIT_IS_LOCAL_IN_DEV}.
          const runKit = selection.kit && env !== undefined && env !== LOCAL_ENVIRONMENT;
          const deployKit = async (): Promise<KitDeployReport | null> =>
            runKit
              ? await deployKitWorkers({
                  projectDir,
                  project: requireProjectName(await loadProject(projectDir)),
                  env: env as string,
                  environments: loadProjectEnvironments(await loadProject(projectDir)),
                  productionEnvironments: (await loadProject(projectDir)).seed?.productionEnvironments ?? [],
                  account,
                  force: args.force,
                  audit,
                  // A feature's kit Workers are named for the feature, and the branch is which feature. A
                  // checkout that is not on one is the pass's own problem to state, not a throw that loses the report.
                  ...(await featureOf(projectDir, env as string)),
                })
              : null;
          // **First when an app binds one.** A service binding to a kit Worker names its host's script, and an
          // upload binding a script that does not exist yet is refused — so the host goes up before the binder.
          const kitFirst = runKit && selection.apps && (await bindsKitWorker({ projectDir }));
          const kitEarly = kitFirst ? await deployKit() : null;

          // The adopter's Workers, each gated on a hash of the bundle wrangler would upload.
          const deploys = selection.apps
            ? await deployProject({
                projectDir,
                account,
                env,
                audit,
                privacy: privacy?.attestation,
                force: args.force,
                readVars: await accountVarsReader(account),
                writeVar: await accountVarWriter(account),
              })
            : [];
          // A deploy that shipped but is not the thing answering at the declared address is a failure too,
          // and it fails the pipeline rather than printing a line nobody reads. Two shapes count: a
          // *consistent* mismatch, and nothing answering at all. A gradual rollout and a Worker that
          // answered without a version are both inconclusive, and failing on either would train everyone to
          // ignore the check.
          const appsFailed = deploys.some((deploy) => !deploy.ok) || deployVerificationFailed(deploys);

          const kit: KitDeployReport | null = kitFirst ? kitEarly : await deployKit();
          const kitFailed = kit !== null && kitDeployFailed(kit);
          const failed = appsFailed || kitFailed;
          // The dashboard, offered to a named environment that has none. An offer, not a `next`: connecting
          // is the person's to choose, and its sign-in is theirs to approve.
          const offers = await dashboardOffers({ projectDir, env, account, failed });

          if (args.json) {
            // `pithy migrate`, when the schema this deploy shipped against is behind it. Absent otherwise.
            const next = deployNext({ env, pending, failed });
            process.stdout.write(
              `${formatJsonLine({
                command: "deploy",
                env: env ?? null,
                pendingMigrations: pending ?? null,
                workers: deploys,
                kit: kit?.workers ?? null,
                // Beside the rows rather than among them: a problem names no capability, so it is not a
                // row — and a payload that carried it as one would say a capability failed that this run
                // never even saw. `null` when the kit half did not run, exactly as `kit` is.
                kitProblems: kit?.problems ?? null,
                dryRun: false,
                privacy: privacyView(privacy),
                next,
                offers,
              })}\n`,
            );
            if (failed) process.exitCode = runExit(deploys, appsFailed);
            return;
          }

          // Every per-Worker line has already been written, as that Worker settled — `project/deploy.ts`
          // and `project/deployKit.ts` stream them through the narration seam. What is left here is what is
          // true of the run as a whole.
          if (kit) {
            // After the rows, because a problem explains a set that is short rather than a Worker that
            // failed — and because an operator scanning red lines must find it whether the set was short
            // by one capability or by all of them.
            for (const problem of kit.problems) process.stdout.write(`${summarizeKitProblem(problem)}\n`);
          }
          // Said out loud rather than left as an absence: a bare deploy used to ship only `apps/`, and now
          // that it can ship both, "nothing about the kit appeared" must not be how an operator learns it.
          if (selection.kit && !runKit) {
            process.stdout.write(`${env === LOCAL_ENVIRONMENT ? KIT_IS_LOCAL_IN_DEV : NO_ENV_FOR_KIT}\n`);
          }
          if (failed) {
            process.exitCode = runExit(deploys, appsFailed); // The per-worker lines are the report; non-zero for CI.
            return;
          }
          if (offers) process.stdout.write(`${dashboardOfferLine(env as string, offers)}\n`);
          process.stdout.write(`${formatDone()}\n`);
        },
        eventsOption("deploy", args),
      ),
  }),
  {
    output: "document",
    // 3: a kit Worker's `outcome`, in the payload and the events, takes `deleted`.
    schemaVersion: 3,
    payload: DeployPayload,
    events: DeployEvents,
    mutates: true,
    idempotent: true,
    needsNetwork: true,
    flagGroups: [EVENTS_NEED_JSON],
  },
);

/** What {@link planDeploy} is handed: the run's own settled inputs. */
interface PlanDeployOptions {
  projectDir: string;
  env: string | undefined;
  account: CloudflareAccountSelection | null;
  selection: { apps: boolean; kit: boolean };
  force: boolean;
  json: boolean;
  /** The privacy attestation the real deploy would write, so the dry run's argv is the deploy's. */
  privacy: DeployPrivacy | undefined;
}

/**
 * **`pithy deploy --dry-run`: Pithy's plan, then wrangler's.**
 *
 * Reached only once every gate the deploy refuses on has passed, so what is left is the plan. Pithy's half
 * first: the migrations the environment has not applied, named — the deploy leaves them to `pithy migrate`, and
 * says so. Then each app Worker is built, in a private copy of the project, and handed to `wrangler deploy
 * --dry-run`, under its own step, so a bundle that does not build fails here with the build's error rather than
 * at the deploy, and its stamp is compared as the deploy compares it. The kit half reads each stamp and plans the
 * uploads it would make, and the kit Workers it would delete. Nothing is uploaded and nothing is audited.
 *
 * It exits the way the real deploy would have: 0, or 1 for a Worker that would fail — a report with a failed
 * row, as the deploy's own is (`docs/CLI.md` §3.8).
 */
async function planDeploy(options: PlanDeployOptions): Promise<void> {
  const { projectDir, env, account, selection } = options;
  // Read as `pithy migrate --dry-run` reads it, refusals and all; a refusal here is the note's reason.
  const pending = await readPendingForPlan(env, async () =>
    planMigrateProject({
      projectDir,
      project: requireProjectName(await loadProject(projectDir)),
      account,
      env: env as string,
    }),
  );
  const deploys = selection.apps
    ? await deployProject({
        projectDir,
        account,
        env,
        dryRun: true,
        privacy: options.privacy?.attestation,
        force: options.force,
        readVars: await accountVarsReader(account),
      })
    : [];
  const runKit = selection.kit && env !== undefined && env !== LOCAL_ENVIRONMENT;
  const kit: KitDeployReport | null = runKit
    ? await deployKitWorkers({
        projectDir,
        project: requireProjectName(await loadProject(projectDir)),
        env: env as string,
        environments: loadProjectEnvironments(await loadProject(projectDir)),
        productionEnvironments: (await loadProject(projectDir)).seed?.productionEnvironments ?? [],
        account,
        force: options.force,
        dryRun: true,
        ...(await featureOf(projectDir, env as string)),
      })
    : null;
  const input: DeployPlanInput = { env, pending, deploys, kit };
  const plan = deployPlan(input);
  const exit = deployPlanExit(input);

  if (options.json) {
    process.stdout.write(
      `${formatJsonLine({
        command: "deploy",
        env: env ?? null,
        pendingMigrations: pending.state === "read" ? pending.migrations.length : null,
        workers: deploys,
        kit: kit?.workers ?? null,
        kitProblems: kit?.problems ?? null,
        dryRun: true,
        privacy: privacyView(options.privacy),
        plan,
      })}\n`,
    );
  } else {
    for (const problem of kit?.problems ?? []) process.stdout.write(`${summarizeKitProblem(problem)}\n`);
    const unverified = options.privacy ? unverifiableGateLine(options.privacy) : undefined;
    if (unverified) process.stdout.write(`${unverified}\n`);
    if (selection.kit && !runKit) {
      process.stdout.write(`${env === LOCAL_ENVIRONMENT ? KIT_IS_LOCAL_IN_DEV : NO_ENV_FOR_KIT}\n`);
    }
    process.stdout.write(`${[...planText(plan), "Dry run. Nothing uploaded."].join("\n")}\n`);
  }
  if (exit !== EXIT.ok) process.exitCode = exit;
}

/** The feature a `--env feature` deploy is, read off the branch — or nothing, which the kit pass refuses by name. */
async function featureOf(projectDir: string, env: string): Promise<{ feature?: FeatureIdentity }> {
  if (env !== FEATURE_ENVIRONMENT) return {};
  const feature = await branchIdentityWithoutWorkers(projectDir).catch(() => undefined);
  return feature ? { feature } : {};
}

/** The exit a failed run ends with: a classified Worker row's, when the apps half failed with one, or 1. */
function runExit(deploys: readonly WorkerDeploy[], appsFailed: boolean): number {
  return appsFailed ? deployFailureExit(deploys) : EXIT.failed;
}
