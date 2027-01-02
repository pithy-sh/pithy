// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { existsSync, readFileSync } from "node:fs";
import { readdir, readFile, realpath } from "node:fs/promises";
import { platform as osPlatform, release as osRelease } from "node:os";
import { isAbsolute, join, relative, resolve as resolvePath, sep } from "node:path";
import { cliAtVersion, commandName, commandNameOf, pithyCommand, type WorkerDir } from "@pithy-sh/core/src/cli/command";
import { PithyError, ValidationError } from "@pithy-sh/core/src/error/pithyError";
import { LOCAL_ENVIRONMENT } from "@pithy-sh/core/src/naming/environment";
import { defineCommand } from "citty";
import { z } from "zod";
import { addAction } from "../capabilities/addCommand";
import { providerExample } from "../capabilities/entitlementGap";
import { ManifestFault } from "../capabilities/manifests";
import { MissingPrerequisite } from "../capabilities/prerequisites";
import {
  capabilityProvisionRemedies,
  capabilityProvisionRemedy,
  remediesSentence,
} from "../capabilities/provisionCommand";
import {
  type BindingDeclines,
  type BuildReconcilePlanOptions,
  buildReconcilePlan,
  EntitlementGap,
  GeneratedValueDrift,
  type GeneratedValues,
  type ReconcilePlan,
  undeclinableReason,
} from "../capabilities/reconcile";
import { projectSecretApplicability, type SecretApplicability } from "../capabilities/secretApplicability";
import { pithyOffline } from "../cloudflare/config";
import { withContract } from "../contract/commandContract";
import { localDevStorePath } from "../devSecrets/store";
import { AgentEndpointHealth } from "../doctor/agentEndpoint";
import {
  type AuditSinksCheck,
  type AuditSinksOptions,
  checkAuditSinks,
  describeAuditSinks,
} from "../doctor/auditSinks";
import { type BindingScopeHealth, repointableIds, type SplitGlobalBinding } from "../doctor/bindingScope";
import { BIOME_INCLUDES_ACTION, type BiomeIncludesCheck, checkBiomeIncludes } from "../doctor/biomeIncludes";
import type { CapabilityReachHealth } from "../doctor/capabilityReach";
import { type CloudflareAccess, checkCloudflareAccess, describeCloudflareAccess } from "../doctor/cloudflare";
import { ConsentHealth, ConsentPurposeFinding } from "../doctor/consent";
import {
  checkDeclaredNames,
  type DeclaredNamesCheck,
  describeDeclaredName,
  describeUnrecognizedOwnBinding,
} from "../doctor/declaredNames";
import { checkDevPreferences, type DevPreferencesCheck, describeDevPreferences } from "../doctor/devPreferences";
import {
  checkDevSecrets,
  checkDevSecretsLocation,
  type DevSecretsCheck,
  type DevSecretsLocationCheck,
  describeDevSecrets,
  describeDevSecretsLocation,
  devSecretsHealthy,
} from "../doctor/devSecrets";
import { checkDevVars, type DevVarsCheck, describeDevVars, devVarsHealthy } from "../doctor/devVars";
import { checkDevVarsLocal, type DevVarsLocalCheck, describeDevVarsLocal } from "../doctor/devVarsLocal";
import { checkDocsMcp, DOCS_MCP_ACTION, type DocsMcpCheck, describeDocsMcp } from "../doctor/docsMcp";
import {
  checkDuplicateCapabilities,
  DUPLICATE_CAPABILITIES_ACTION,
  type DuplicateCapabilitiesCheck,
  describeDuplicateCapabilities,
} from "../doctor/duplicateCapabilities";
import {
  checkEnvironmentConfigs,
  describeEnvironmentConfigs,
  type EnvironmentConfigsCheck,
} from "../doctor/environmentConfigs";
import {
  checkEnvironmentInheritance,
  describeEnvironmentInheritance,
  type EnvironmentInheritanceCheck,
} from "../doctor/environmentInheritance";
import type { EnvironmentMigrations, RemoteSkip } from "../doctor/environmentMigrations";
import { checkEnvironments, describeEnvironmentDrift, type EnvironmentsCheck } from "../doctor/environments";
import { checkExpoReact, describeExpoReact, EXPO_REACT_ACTION, type ExpoReactCheck } from "../doctor/expoReact";
import { DoctorFailures, doctorFailures } from "../doctor/failures";
import {
  checkFeatureRatelimitIds,
  FEATURE_RATELIMIT_IDS_ACTION,
  type FeatureRatelimitIdsCheck,
} from "../doctor/featureRatelimitIds";
import {
  capabilityReachPlan,
  DoctorFix,
  docsConnectFix,
  EMPTY_DEV_VARS_FIX,
  healthWithFixes,
  missingBindingFix,
  prerequisitePlan,
  secretBindingFix,
  strandedTurnstileFix,
  unrenderedTurnstileFix,
  upgradeFix,
  varStanzaFix,
} from "../doctor/findingFixes";
import { checkGuestSignIn, describeGuestSignIn, type GuestSignInCheck } from "../doctor/guestSignIn";
import {
  buildProjectHealth,
  type MigrationHealth,
  type ProjectHealth,
  type ReadCapabilityReach,
  type WorkerChecks,
} from "../doctor/health";
import { checkHostBindings, describeHostBinding, type HostBindingsCheck } from "../doctor/hostBindings";
import {
  checkKeptSnapshots,
  describeKeptSnapshots,
  KEPT_SNAPSHOTS_ACTION,
  type KeptSnapshotsCheck,
} from "../doctor/keptSnapshots";
import { checkLocalDelivery, describeLocalDelivery, type LocalDeliveryCheck } from "../doctor/localDelivery";
import {
  checkLocalLakehouse,
  describeLocalLakehouse,
  LOCAL_LAKEHOUSE_ACTION,
  type LocalLakehouseCheck,
} from "../doctor/localLakehouse";
import {
  checkPaymentsAllowances,
  describePaymentsAllowances,
  namesUnrestricted,
  type PaymentsAllowancesCheck,
  type PaymentsAllowancesOptions,
} from "../doctor/paymentsAllowances";
import {
  checkPortsRegistry,
  describePortsRegistry,
  type PortsRegistryCheck,
  type PortsRegistryEntry,
} from "../doctor/portsRegistry";
import { checkProjectName, describeProjectName, type ProjectNameCheck } from "../doctor/projectName";
import { checkRetention, describeRetention, type RetentionCheck, type RetentionOptions } from "../doctor/retention";
import {
  checkRootImports,
  describeRootImports,
  ROOT_IMPORTS_ACTION,
  type RootImportsCheck,
} from "../doctor/rootImports";
import { ScopeGateFinding, ScopeGateHealth } from "../doctor/scopeGates";
import { checkSecretBindings, describeSecretBindings, type SecretBindingsCheck } from "../doctor/secretBindings";
import {
  checkSecretRotations,
  describeSecretRotations,
  type SecretRotationsCheck,
  type SecretRotationsOptions,
  secretRotationsFix,
} from "../doctor/secretRotations";
import {
  checkSecretTables,
  describeSecretTables,
  type SecretTablesCheck,
  type SecretTablesOptions,
  secretTablesFix,
} from "../doctor/secretTables";
import { checkSelfBinding, describeSelfBinding, type SelfBindingCheck } from "../doctor/selfBinding";
import {
  checkServiceBindings,
  describeServiceBinding,
  type ServiceBindingsCheck,
  serviceBindingDetail,
  serviceBindingFix,
  serviceBindingRemedy,
} from "../doctor/serviceBindings";
import {
  describeSettingsAccount,
  describeSettingsFinding,
  type SettingsCheck,
  type SettingsFindingEntry,
} from "../doctor/settings";
import { doctorSettingsCheck } from "../doctor/settingsSources";
import { checkSharedRuntimes, describeSharedRuntimes, type SharedRuntimesCheck } from "../doctor/sharedRuntimes";
import {
  checkSupportSearchTriggers,
  describeSupportSearchTriggers,
  type SupportSearchTriggersCheck,
  type SupportSearchTriggersOptions,
  supportSearchFix,
} from "../doctor/supportSearchTriggers";
import {
  checkTestBindings,
  describeTestBindings,
  TEST_BINDINGS_ACTION,
  type TestBindingsCheck,
  type TestBindingsWorker,
} from "../doctor/testBindings";
import {
  type ComposeWorkerFor,
  checkTurnstileSitekeys,
  describeTurnstileSitekeys,
  type TurnstileSitekeysCheck,
  type TurnstileSitekeysOptions,
} from "../doctor/turnstileSitekeys";
import { checkVarStanzas, describeVarStanzas, VAR_STANZAS_ACTION, type VarStanzasCheck } from "../doctor/varStanzas";
import {
  checkWorkerNames,
  describeReservedWorkerName,
  describeWorkerName,
  describeWorkerNameConvention,
  type WorkerNameCheck,
} from "../doctor/workerName";
import { devConfigPath } from "../feature/devConfig";
import { linkedWhereDeclared } from "../kitPackages/plan";
import {
  crossesBreakingBoundary,
  type DeclaredSpec,
  declaredSpecs,
  type NoCommandReason,
  type PackageAdvice,
  packageCommand,
} from "../kitPackages/ranges";
import {
  checkSnappyAliases,
  describeMissingSnappyAlias,
  SNAPPY_ALIAS_ACTION,
  type SnappyAliasCheck,
} from "../lakehouse/snappyAlias";
import { describeUndeclared, undeclaredRemedy } from "../migrations/ledger";
import { type FetchLike, fetchLatestVersion, type LatestInfo } from "../notifier/check";
import { detectInstaller, type Installer, upgradeCommandFor } from "../notifier/installer";
import { readState, setNotifierFlag, stateDir, stateFilePath, writeState } from "../notifier/state";
import { classifyBump } from "../notifier/version";
import { readRcFile } from "../platform/rc";
import { aliasRcPaths, detectShell, type ShellInfo } from "../platform/shell";
import {
  type AttestationCheck,
  type AttestationModeOptions,
  checkAttestation,
  describeTestAttestation,
} from "../project/attestationMode";
import { resolveWorkersFor } from "../project/composeFor";
import { loadProject, loadProjectEnvironments, type ProjectConfig, projectCloudflareAccount } from "../project/config";
import { checkOrigins, describeOriginDrift, type OriginsCheck, originDriftFix } from "../project/domains";
import { checkExtensions, describeExtension, type ExtensionsCheck } from "../project/extensions";
import { detectPackageManager } from "../project/packageManager";
import type { ResolvedWorker } from "../project/workerScope";
import { checkWorkflows, describeWorkflowDrift, type WorkflowsCheck, workflowDriftFix } from "../project/workflows";
import { workspaceMembers } from "../project/workspaceMembers";
import { describeUnrepeatedKey } from "../project/wranglerInheritance";
import { provisionFixCommand, provisionRemedy } from "../provision/provisionFix";
import { formatJsonLine, withErrorReporting } from "../terminal/output";

/**
 * `pithy doctor` (docs/CLI.md §5.6): the user-initiated health check. It bypasses the 24-hour notifier
 * cache for a fresh registry query, reports the full toolchain state (CLI version, shell/alias, config,
 * project capability versions) plus a `Project health` block — `pithy upgrade`'s reconcile in read-only
 * mode — and exits non-zero when a health check fails so CI can gate on drift. Toolchain state alone never
 * fails the exit. Outside a Pithy project the `Project:` line says there is no config here and every other
 * `Project*` line is omitted — including `Project name:`, because with no project there is no name question.
 *
 * The health block is **per Worker**: each Worker under `apps/` carries its own `pithy.config.ts` and
 * `wrangler.jsonc`, so each drifts on its own. Any unhealthy Worker fails the exit. `--worker <name>`
 * narrows the block to one — the same flag `migrate`, `seed`, `upgrade`, and `env` take (docs/CLI.md §1.1),
 * so CI can gate on a single Worker's health.
 */

/** The alias-block marker `pithy alias` writes — reused here to detect an installed `p.` shortcut. */
const ALIAS_MARKER = `# >>> ${commandName("alias")} >>>`;

/**
 * Whether the `p.` alias is installed — **three states, because a boolean cannot say "I could not tell".**
 *
 * The rc file is the one thing in this report `doctor` reads out of the adopter's own shell config, and
 * an unreadable one — wrong mode, a dangling symlink, an `EIO` — must not take the rest of
 * {@link buildDoctorReport} with it. Nor can it read as `false`: `Alias: not installed` about a file nothing
 * could read is a lie, and the adopter's next move on reading
 * it is `pithy alias` — which fails on the same file. So the third state is said out loud, and it names
 * the file, which is the only thing anybody can act on.
 */
export type AliasState = "installed" | "not-installed" | "unknown";

/** The alias line's whole answer: which state, about which file, and why when nobody could tell. */
export interface AliasStatus {
  state: AliasState;
  /** The rc file the answer is about, or `null` when no shell was detected and none was resolved. */
  rcPath: string | null;
  /**
   * Why the file would not read. Set exactly when {@link AliasStatus.state} is `unknown`.
   *
   * The refusal's own sentence — `readRcFile` owns those words — and never a byte of the file's
   * contents: an rc file is where a developer keeps `export GITHUB_TOKEN=…`.
   */
  reason: string | null;
}

/**
 * One actionable sentence from a thrown failure — `message` and `action`, never `detail`.
 *
 * `detail` is throw-site context and the HTTP codec strips it for a reason; these lines reach a terminal
 * and `--json`.
 */
function messageOf(error: unknown): string {
  if (error instanceof PithyError) return `${error.payload.message} ${error.payload.action ?? ""}`.trim();
  return error instanceof Error ? error.message : String(error);
}

/**
 * Read the rc file and answer all three ways it can go.
 *
 * No shell is `not-installed` rather than `unknown`: nothing was refused, there is simply no rc file this
 * platform's detection would write to, and `pithy alias` prints manual instructions for exactly that case.
 */
async function aliasStatus(shell: ShellInfo | null, readRc: (path: string) => Promise<string>): Promise<AliasStatus> {
  if (!shell) return { state: "not-installed", rcPath: null, reason: null };
  try {
    // One logical location, several files: PowerShell's alias lives in each family's profile, and a
    // block in any of them is an installed alias. A file that will not open is the
    // `unknown` answer below — an rc file that exists and cannot be read must not read as absent.
    for (const path of aliasRcPaths(shell)) {
      if ((await readRc(path)).includes(ALIAS_MARKER)) return { state: "installed", rcPath: path, reason: null };
    }
    return { state: "not-installed", rcPath: shell.rcPath, reason: null };
  } catch (error) {
    return { state: "unknown", rcPath: shell.rcPath, reason: messageOf(error) };
  }
}

const VERSION = (
  JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version: string }
).version;

/**
 * Whether a version could be compared against the registry at all.
 *
 * **`unknown` exists because a boolean cannot say "I did not find out".** The registry lookup fails for
 * ordinary reasons — offline, an outage, a package not published yet — and collapsing that into
 * `upToDate: true` made `doctor` report currency it had never established. A diagnostic that answers
 * confidently when it could not check is worse than one that says nothing.
 */
export type VersionState = "current" | "outdated" | "unknown";

/** The CLI-version block of the report. */
export interface CliStatus {
  installed: string;
  latest: string | null;
  installer: Installer;
  state: VersionState;
  upgradeCommand: string;
}

/** One installed project capability's version state. */
export interface CapabilityStatus {
  name: string;
  installed: string;
  latest: string | null;
  state: VersionState;
  /**
   * The command that clears an outdated row, or `null` — for a row that is not outdated, and for one no
   * `pithy` command moves. Decided from what the project declares, by the rule `--packages` moves by.
   */
  command: string | null;
  /** The declared spec `pithy upgrade --packages` leaves alone, when that is why `command` is `null`. */
  declaredAs: string | null;
  /** Why `command` is `null` for an outdated row, or `null`. */
  reason: NoCommandReason | null;
}

/** The project-scoped portion of the report; `null` outside a Pithy project. */
export interface ProjectStatus {
  capabilities: CapabilityStatus[];
  health: ProjectHealth;
  /** The project root, whose `apps/<worker>` each named `pithy add` reads its capability's manifest from. */
  dir?: string;
}

/** The complete doctor report — the structured source both the text and `--json` renderers project from. */
export interface DoctorReport {
  cli: CliStatus;
  shell: ShellInfo | null;
  /** Whether the `p.` alias is installed, or whether its rc file could not be read at all. */
  alias: AliasStatus;
  configDir: string;
  stateFile: string;
  notifierEnabled: boolean;
  notifierDisabledBy: "env" | "state" | null;
  project: ProjectStatus | null;
  /** Set when a `pithy.config.ts` is present but could not be loaded (e.g. dependencies not installed). */
  projectLoadError: string | null;
  /**
   * The project's `seed.productionEnvironments`, empty outside a project or when it names none. Read for one
   * fact: whether a failing check's provisioning `fix` would stop at a person's `--confirm` phrase.
   */
  productionEnvironments: readonly string[];
  /** Whether the configured Cloudflare credentials actually reach the account. */
  cloudflare: CloudflareAccess;
  /**
   * Whether the configured project name still matches the names this project's resources were provisioned
   * under — `null` when the root config could not be read, so no name question arises. Set from the same
   * `loadProject` outcome as {@link DoctorReport.project} and {@link DoctorReport.projectLoadError}, which
   * is what keeps the two blocks from disputing whether there is a project here.
   */
  projectName: ProjectNameCheck | null;
  /**
   * Whether each Worker's three names still agree — its `apps/<dir>`, its deployed script name, and its
   * `WORKER` var. `null` outside a readable project, on the same `loadProject` outcome as
   * {@link DoctorReport.projectName}: with no project there are no Workers to name.
   */
  workerNames: WorkerNameCheck | null;
  /**
   * Whether a project that declares it **administers itself** has the `SELF` service binding in every
   * stanza it deploys from. `null` outside a readable project, on the same `loadProject` outcome as
   * the check above: with no root config there is no declaration to hold a stanza to.
   */
  selfBinding: SelfBindingCheck | null;
  /**
   * Whether each declared D1, R2 and queue name in a stanza is the one `pithy provision` composes for that Worker,
   * owned or shared, and whether each `ownBindings` entry names something the Worker composes. `null` outside a
   * readable project. Report-only: it keeps the report verbose and never fails the exit.
   */
  declaredNames: DeclaredNamesCheck | null;
  /**
   * Whether every service binding an app declares reaches a Worker that will be there: no loop, no target
   * that is no Worker, no kit Worker nothing composes. `null` outside a readable project. **It fails the exit.**
   */
  serviceBindings: ServiceBindingsCheck | null;
  /**
   * Whether each Worker's Workflow bindings into the kit hosts reach the host that reads its database: its own, where
   * it owns a binding the host binds, else the shared one. `null` outside a readable project. **It fails the exit.**
   */
  hostBindings: HostBindingsCheck | null;
  /**
   * Whether any Worker declares a rate-limit namespace in the range reserved for features. `null` outside a
   * readable project. **It fails the exit**: `provision` and `deploy` refuse the same stanza.
   */
  featureRatelimitIds: FeatureRatelimitIdsCheck | null;
  /**
   * Whether the project's Biome config excludes `.worktrees`, `dist` or `.wrangler` with a pattern Biome also matches
   * above the project, which excludes every file of a checkout under that directory, a feature worktree among them.
   * `null` outside a readable project. **It fails the exit.**
   */
  biomeIncludes: BiomeIncludesCheck | null;
  /**
   * Whether each Worker composing a lakehouse with `schedules: true` aliases icebird's `hysnappy` in its
   * `wrangler.jsonc`. `null` outside a project. **It fails the exit**: a scheduled run fails to load without it.
   */
  snappyAliases: SnappyAliasCheck | null;
  /**
   * Which AI clients detected on this machine cannot read the Pithy documentation. `null` outside a
   * readable project. **It never fails the exit, and it is not a term in the terse predicate**: an
   * unconnected editor is a choice nobody has made yet rather than a fault, exactly like `Alias: not
   * installed`, and a report that turned verbose over it would be the toolchain nagging.
   */
  docsMcp: DocsMcpCheck | null;
  /**
   * Whether the project's `vitest.workers.config.ts` provides every test binding a composed capability
   * declares. `null` outside a project whose Workers resolved, and `could-not-check` when the check threw. A
   * finding prints in both forms and never fails the exit: a project may test its Workers some other way.
   */
  testBindings: TestBindingsCheck | null;
  /**
   * Whether the project root resolves every package its `vitest.workers.config.ts` imports. `null` outside a
   * project, and `could-not-check` when the check threw. A finding prints in both forms and never fails the exit.
   */
  rootImports: RootImportsCheck | null;
  /**
   * Whether every Expo app resolves the React, and the React DOM it has, that its React Native renderer was built
   * from. `null` outside a project, and `could-not-check` when the check threw or a renderer would not read. A
   * finding prints in both forms and never fails the exit.
   */
  expoReact: ExpoReactCheck | null;
  /**
   * Whether the DuckDB packages `pithy dev` runs a composed lakehouse on are installed. `null` outside a project, and
   * `could-not-check` when the check threw. A finding prints in both forms and never fails the exit.
   */
  localLakehouse: LocalLakehouseCheck | null;
  /**
   * Which composed lakehouse tables keep every snapshot, so a row deleted from one stays in R2. `null` outside a
   * project, and `could-not-check` when the check threw. A finding prints in both forms and never fails the exit: a
   * table that keeps its snapshots is a choice.
   */
  keptSnapshots: KeptSnapshotsCheck | null;
  /**
   * Whether the project root declares a capability as a runtime dependency beside a Worker that declares it. `null`
   * outside a project, and `could-not-check` when the check threw. A finding prints in both forms and never fails
   * the exit.
   */
  duplicateCapabilities: DuplicateCapabilitiesCheck | null;
  /**
   * Whether every stanza of every Worker's `wrangler.jsonc` sets each var the top level sets or the Worker declares,
   * at a value its declaration takes. `null` outside a project, and `could-not-check` when the check threw. A finding
   * prints in both forms. **A finding about a declared var fails the exit**; an undeclared var a stanza drops never
   * does, since nothing declares what it should be.
   */
  varStanzas: VarStanzasCheck | null;
  /**
   * Whether every Worker's `env.<name>` stanzas are the environments the root config declares, and
   * whether a declaration changed after resources were provisioned under the old names. `null` outside a
   * readable project, on the same `loadProject` outcome as the two above: with no declaration there is
   * nothing to compare a stanza to.
   */
  environments: EnvironmentsCheck | null;
  /**
   * Whether every `env.<name>` stanza repeats the top-level keys wrangler does not give it. `null`
   * outside a project — with no `apps/` there is no `wrangler.jsonc` to read.
   *
   * The block above asks whether the *stanzas* are the right set; this asks what is inside one. A key
   * wrangler does not inherit — `vars`, `version_metadata`, every binding block — is absent in an
   * environment that does not repeat it, whatever the top level says.
   *
   * **It reports and never fails the exit**, on the same rule `devVars`, `devSecrets` and `secretBindings`
   * follow. Every project scaffolded before this landed is in violation for `version_metadata`, because
   * the template they copied from was, and an upgrade that turns a green `pithy doctor` red in CI is a
   * surprise rather than a diagnosis.
   */
  environmentInheritance: EnvironmentInheritanceCheck | null;
  /**
   * Where this project's Turnstile renders no widget, and which `TURNSTILE_SITEKEY_*` vars an older
   * provisioner stranded where nothing reads them. `null` outside a project.
   *
   * **It reports and never fails the exit.** Every project provisioned before the sitekey moved into
   * `pithy.config.ts` is in this state by construction.
   */
  turnstileSitekeys: TurnstileSitekeysCheck | null;
  /**
   * Where `pithy_support_search` is provisioned with no triggers maintaining it — the one upgrade gap
   * left by moving the support full-text index off its three hand-written call sites. `null` outside a
   * project, and `not-applicable` on every project that composes no support or leaves `search.fts` off.
   *
   * **It reports and fails the exit only on a finding.** A skipped remote read still prints its line,
   * because a skip that printed nothing would be indistinguishable from a healthy project.
   */
  supportSearchTriggers: SupportSearchTriggersCheck | null;
  /**
   * The declared secret tables (`defineSecretTable`) and, per environment, whether every row is on the newest
   * master key. `null` outside a project, `not-applicable` on a project that declares none.
   *
   * **It reports and never fails the exit.** A row behind is a rotation that has not reached it yet, and the
   * remedy is the next scheduled pass rather than a command; it keeps the report verbose instead.
   */
  secretTables: SecretTablesCheck | null;
  /**
   * Each declared environment's secrets whose newest rotation attempt failed, with why as a code.
   * `null` outside a project, `not-applicable` on a project composing no secrets capability.
   *
   * **It reports and never fails the exit**, like the line above: a failed unattended rotation's remedy depends
   * on the code — a human at the issuer, the next tick, a dependent re-encrypting — and none of them is a
   * command this report can name for every case. It keeps the report verbose instead.
   */
  secretRotations: SecretRotationsCheck | null;
  /**
   * What this project's payments enforces, and who holds the whole product: each kit meter, whether
   * it is enforced and whether a quota of its name is declared, and every deployed environment's
   * `unrestricted` subjects by name. `null` outside a project, `not-applicable` with no payments composed.
   *
   * **It reports and never fails the exit.** An unrestricted subject is a legitimate grant — an Enterprise
   * contract, the operator's own account — and the point is that it is never invisible, not that it is wrong.
   */
  paymentsAllowances: PaymentsAllowancesCheck | null;
  /**
   * Where the audit trail is shipped: every sink each Worker declares — its profile, its host, its filter,
   * whether it ships personal values — and whether each deployed environment holds its token. `null` outside a
   * project, `not-applicable` when nothing ships. **It reports and never fails the exit**: an unset token is an
   * unbound secret, which reports on this report's standard and gates nothing.
   */
  auditSinks: AuditSinksCheck | null;
  /**
   * How long each Worker keeps what it keeps, as its `retention` block resolves over what it composes, and every
   * legal hold standing in each deployed environment. `null` outside a project, `not-applicable` when no Worker
   * declares a block or composes the control plane. **It reports and never fails the exit**: a refused block is
   * also the deploy's refusal, and a hold is a decision, not a fault.
   */
  retention: RetentionCheck | null;
  /**
   * Whether every declared environment's `pithy.config.ts` **loads** — the question the block above
   * does not ask, because comparing a stanza to a declaration never evaluates either config. `null`
   * outside a project with Workers, where nothing composes in any environment.
   *
   * **It fails the exit**, unlike its two secret-flavored neighbors. A config that throws under `prod` is
   * a fault the checkout's own files positively establish, with no account reached and nothing inferred,
   * and every command that composes that environment — `deploy`, `migrate`, `provision`, `dev` — fails the
   * same way. There is no day-one state to spare: a freshly scaffolded project composes everywhere.
   */
  environmentConfigs: EnvironmentConfigsCheck | null;
  /**
   * Whether every environment this project declares names every origin it answers on. `null`
   * outside a readable project, on the same `loadProject` outcome as the checks above: with no declared
   * set there is nothing to ask about.
   *
   * The question `pithy deploy` refuses on, asked without being asked — so an environment with no origin,
   * or one whose `workers.dev` subdomain nobody decided about, is findable before a deploy is attempted
   * rather than at the end of one.
   */
  origins: OriginsCheck | null;
  /**
   * Whether each declared environment's `wrangler.jsonc` stanza binds exactly the Workflows and cron its
   * Worker's app capability declares. `null` outside a readable project, or one that names no
   * project — a Workflow name leads with the project, so without one there is nothing to compare.
   *
   * The one fault in this report that is otherwise **completely silent**. A declared job that was never
   * synced ships with no `workflows` entry and no `triggers.crons`: the cron never fires, and no request
   * fails, no log line appears and no probe goes red to say so.
   */
  workflows: WorkflowsCheck | null;
  /**
   * Every production environment whose auth sets attestation to `test`, which accepts the documented test
   * assertion. `null` outside a project. Production is `prod` and each name in `seed.productionEnvironments`.
   */
  attestation: AttestationCheck | null;
  /**
   * Every production environment that offers guest sign-in with neither attestation nor Turnstile in front of it.
   * `null` outside a project, and `could-not-check` when a composition threw and nothing was found. A finding prints
   * in both forms and never fails the exit.
   */
  guestSignIn: GuestSignInCheck | null;
  /**
   * What an adopter plugged into a capability — a Better Auth plugin composed through the auth
   * capability's config is the first. `null` outside a readable project, on the same
   * `loadProject` outcome as the checks above: with no Workers there is nothing composed to read.
   *
   * It reports and **never fails the exit**, and it is the only block here that is not about a fault.
   * An extension an adopter deliberately added is not drift. What it must not be is invisible: it has
   * no `package.json` for `Project capabilities:` to name it from, and it adds routes to the Worker and
   * tables to the database all the same.
   */
  extensions: ExtensionsCheck | null;
  /**
   * This project's dev-login preference file: where it goes, whether it is there, and whether it says
   * anything a seed can use. `null` outside a readable project, on the same footing as the two above.
   *
   * It sits in the report because nothing else could say it. `dev.json` is machine-local and named by
   * nothing in the checkout, so this line names the directory `pithy seed` reads.
   */
  devPreferences: DevPreferencesCheck | null;
  /**
   * Where this machine's dev-port registry is, and whether an older CLI left one in the checkout.
   *
   * It sits in the report for the reason `devPreferences` does, one step further out: the registry lives
   * outside the checkout, where nothing would otherwise make it findable. It decides every port `pithy dev` binds
   * and nothing in the project mentions it.
   *
   * `null` outside a project — the stray half of the check is a question about a checkout.
   */
  portsRegistry: PortsRegistryCheck | null;
  /**
   * Whether this checkout has been set up: `pithy setup`, `pithy dev` or `pithy feature create` pinned its
   * ports in `.dev.config.json`. `null` outside a project.
   *
   * It decides one thing, the action a finding names. On a checkout nothing has set up, every local
   * gap — no dev master key, `dev` unmigrated — has one remedy, `pithy setup`, and naming the narrower
   * commands it replaces sends a newcomer through them one refusal at a time.
   */
  checkoutSetUp: boolean | null;
  /**
   * Whether any declared `d1`-backed secret is still sitting in `.dev.vars`, and whether the secrets file
   * is readable by anyone but its owner. `null` outside a project that composes `secrets` — with no
   * registry there is no declared name, and so no misplaced one.
   *
   * It reports and never fails the exit. Every project that predates the dev secrets file has misplaced
   * secrets by definition, and an upgrade that turns a green `pithy doctor` red in CI over a file that
   * still works is a surprise rather than a diagnosis. Migration is told, not enforced.
   */
  devSecrets: Checked<DevSecretsCheck> | null;
  /**
   * Whether every declared environment binds the `cf-secrets-store` secrets its Worker reads.
   * `null` outside a project that composes `secrets` — with no registry there is nothing to bind.
   *
   * It reports and never fails the exit, on the same rule its neighbors follow: every project that
   * composed `secrets` and has not yet run `pithy secrets provision` is in this state, and so is every
   * project that predates the stanza existing at all. That is a step not yet taken rather than a
   * contradiction. What it must not be is silent: otherwise the only thing that reports a
   * missing binding is the Worker's own 500 on its first request.
   */
  secretBindings: SecretBindingsCheck | null;
  /**
   * Whether each composed capability's **settings work**, as opposed to being merely present.
   * `null` when no capability any Worker composes declares a check — the ordinary case, and silent.
   *
   * Every other project check in this report asks a presence question, and all of them pass while
   * `fromAddress` names a domain nobody onboarded, the link-signing key was never created, and
   * `BASE_URL` points at a host nothing serves. Only the capability knows what its own values must be,
   * so the capability declares the check and this runs it — keyed on the composed instance, never on a
   * `pithy.manifest.json`, because two published capability packages ship none.
   *
   * **It fails the exit on a finding, from either tier.** A local finding is established from the
   * project's own files; an account finding is established from an account that was actually reached.
   * An account that could *not* be reached is reported as skipped and gates nothing, which is why the
   * account tier's state is carried rather than inferred from an empty finding list.
   */
  settings: SettingsCheck | null;
  /**
   * Whether local email delivery is **live** — whether a magic link triggered from localhost leaves this
   * machine or is written to disk. `null` when nothing composed puts a message on the wire.
   *
   * Not a fault, and it never fails the exit: the simulator is a legitimate choice, and an offline
   * machine has no other. It prints because silence would be read as "of course it sends", which is the
   * assumption that had developers waiting on an inbox for mail no local process could ever have posted.
   * The verdict is {@link deliveryPreflight}'s own, so this and `pithy dev` cannot disagree.
   */
  localDelivery: LocalDeliveryCheck | null;
  /**
   * Whether one `zod`, one `kysely` and one `hono` are resolved, or several.
   *
   * `null` outside a readable project, on the same footing as the checks above.
   */
  sharedRuntimes: SharedRuntimesCheck | null;
  /**
   * What is in a `.dev.vars.local` that nothing else in the project knows about — a key that exists only
   * in dev, and a key that shadows a registry secret. `null` when there is nothing to say, which is every
   * project with no `.dev.vars.local` anywhere.
   *
   * It reports and never fails the exit, for the reason {@link ./devVarsLocal} gives: both states are
   * legitimate, and neither may be invisible.
   */
  devVarsLocal: Checked<DevVarsLocalCheck> | null;
  /**
   * The two `.dev.vars` questions nothing else asks: whether each Worker's generated file actually
   * carries anything, and whether the project root's hand-written one is still holding values nothing
   * reads. `null` outside a readable project, on the same footing as the checks above.
   *
   * It reports and never fails the exit, for the same reason {@link DoctorReport.devSecrets} does not:
   * every project that predates the generated file is in this state by definition, and an
   * upgrade that turns a green `pithy doctor` red in CI is a surprise rather than a diagnosis. What it
   * must not be is silent: otherwise the only thing that reports either is a 500 from a running Worker
   * naming the bindings it did not have.
   */
  devVars: Checked<DevVarsCheck> | null;
  /**
   * Where this project's dev secrets file is, and whether it is there. `null` outside a project with a
   * resolvable name, on the same footing as {@link DoctorReport.devPreferences}.
   *
   * **Separate from {@link DoctorReport.devSecrets}, and reported even when that one is `null`.** That
   * check needs a registry to compare against, so a project that has not composed `secrets` yet gets no
   * answer from it — and a location is still the question an adopter has, because the file is outside
   * the checkout and nothing in the project names it. It never fails the exit and it is not a
   * term in the terse predicate: a path is not a fault. It prints in **both** forms of the report for
   * that same reason — a healthy project is the one most likely to be asking where the file is.
   */
  devSecretsFile: Checked<DevSecretsLocationCheck> | null;
  os: { name: string; version: string };
  /** The runtime actually executing, which under Bun is not what `process.versions.node` reports. */
  runtime: RuntimeInfo;
  node: string;
  /**
   * Whether this run refused ambient credentials and every network call — `PITHY_OFFLINE`, or `--offline`.
   *
   * Carried in the report rather than read again at each renderer, because the two things it changes are
   * both *wordings*: a version state of `unknown` means "the registry did not answer" on an ordinary run
   * and "nobody asked it" on this one, and a diagnostic that reports the first when the second happened is
   * describing a network fault that does not exist. `--json` carries it for the same reason one level up —
   * a script reading `state: "unknown"` cannot otherwise tell a skipped check from a failed one.
   */
  offline: boolean;
}

/**
 * A probe's own answer, or that the probe threw.
 *
 * A report is what an adopter reads to find out why something is wrong, so one probe that throws must not
 * lose the other findings, and a failure must not be filed under "not applicable". Every probe is guarded,
 * and every failure lands as a `state` **on the value**: most checks carry a `could-not-check` member of
 * their own, and the ones whose payload is a bag of findings with no discriminant wear this wrapper, so the
 * finding fields are unreachable without narrowing.
 *
 * **`null` still means the question does not arise**, and that is what keeps the two apart: a project that
 * composes no `secrets` has no dev-secrets question, and a project whose registry would not load has one
 * nobody answered.
 */
export type Checked<T> = ({ state: "checked" } & T) | { state: "could-not-check" };

/**
 * Run a probe, and turn a throw into `could-not-check` rather than into a lost report.
 *
 * The `catch` takes no binding: these probes read an adopter's config files, their
 * `.dev.vars`, and their Cloudflare credentials, so what they throw names paths, account ids and — in the
 * worst case — a value. Nothing derived from it reaches a terminal or `--json`. What survives is which
 * check could not run, which is the one thing anybody can act on and which the line already names.
 */
async function probed<T>(probe: () => Promise<T>, unavailable: T): Promise<T> {
  try {
    return await probe();
  } catch {
    return unavailable;
  }
}

/**
 * The same guard for a check whose payload has no discriminant of its own — see {@link Checked}.
 *
 * `try`/`catch` rather than `.catch()` in both, and that is not style. Every one of these probes is an
 * injectable seam, and a seam that throws *before* returning a promise is not a rejected promise —
 * `.catch()` never sees it, and the report dies exactly as it did before the guard was written.
 */
async function checkedProbe<T>(probe: () => Promise<T | null>): Promise<Checked<T> | null> {
  try {
    const answer = await probe();
    // A probe's own `null` is preserved, never wrapped. It is the third fact this report already had a
    // word for — the question does not arise here — and folding it into `checked` would trade one
    // conflation for another.
    return answer === null ? null : { state: "checked", ...answer };
  } catch {
    return { state: "could-not-check" };
  }
}

/**
 * The `devSecrets` payload: every finding with its own sentence, or the state that says nobody looked.
 *
 * Lifted out of the JSON renderer because it is the one probe whose payload is long enough that a
 * conditional expression around it stopped being readable — and because it has a second shape a
 * consumer has to be able to tell apart from `null`. `null` is "this project composes no secrets";
 * `{ state: "could-not-check" }` is "it does and nobody could read the registry".
 */
function jsonDevSecrets(value: Checked<DevSecretsCheck> | null, setUp: boolean): Record<string, unknown> | null {
  if (value === null) return null;
  const check = reported(value);
  if (check === null) return { state: "could-not-check" };
  return {
    state: "checked",
    path: check.path,
    misplaced: check.misplaced,
    missing: check.missing,
    // The two the human block prints, carried so a JSON consumer sees the same fault classes: `malformed`
    // flips the exit, and a script that missed it would read a value the next seed refuses as healthy.
    bootstrapMissing: check.bootstrapMissing,
    // Beside it: a bootstrap secret `pithy add secrets` does not mint is a different finding
    // with a different remedy, and folding the two lost the distinction a script would branch on.
    bootstrapUnmintable: check.bootstrapUnmintable,
    // And what this project's configuration cannot reach at all — the names taken *out* of
    // `missing`, each with the reason. The text report says nothing about these on purpose: a settled
    // configuration is not a fault, and `pithy secrets ls` is the inventory that marks every one. It is
    // here because an agent driving `doctor --json` would otherwise see three secrets disappear between
    // two releases with nothing saying why, which is the one way filtering can lie.
    inapplicable: check.inapplicable,
    malformed: check.malformed,
    undeclared: check.undeclared,
    mode: check.mode === null ? null : check.mode.toString(8),
    // The loader's sentence, a `string | null`: it names the secret and the shape. A script gates on
    // `healthy`, not on this.
    unreadable: check.unreadable,
    // The one field a script can gate on without enumerating fault names. Through the same function the
    // exit code is computed from, so the payload and the exit cannot come to two answers — and so the
    // next fault class added here needs no consumer to be updated.
    healthy: devSecretsHealthy(check),
    // The Workers this project has that nobody could ask what they declare. Carried here so an
    // agent can tell "no secrets" from "nothing loaded".
    unresolvable: check.unresolvable,
    detail: describeDevSecrets(check, { setUp }),
  };
}

/**
 * The check when the probe answered, and `null` when it either did not arise or could not run.
 *
 * A convenience for the render sites that treat "no answer" alike — the ones that must say *which*
 * kind of no-answer it is read `state` directly, and there are lines below that do.
 */
function reported<T>(value: Checked<T> | null): T | null {
  return value?.state === "checked" ? value : null;
}

/**
 * The interpreter running the CLI.
 *
 * Reporting `process.versions.node` alone is actively wrong under Bun: Bun sets it to the Node version it
 * emulates, so `doctor` would name a runtime that is not executing — the one thing a diagnostic must not do.
 * Both are kept, because the emulated level is what the `engines.node >= 22` floor is judged against.
 */
export interface RuntimeInfo {
  /** `Bun` or `Node`. */
  name: string;
  /** The runtime's own version. */
  version: string;
  /** The Node version being emulated, when the runtime is not Node itself. */
  nodeCompat: string | null;
}

/** Detect the executing runtime. `process.versions.bun` is Bun-only and absent from Node's typings. */
export function detectRuntime(versions: NodeJS.ProcessVersions = process.versions): RuntimeInfo {
  const bun = (versions as { bun?: string }).bun;
  if (bun) return { name: "Bun", version: bun, nodeCompat: versions.node };
  return { name: "Node", version: versions.node, nodeCompat: null };
}

/** The CLI's package name. */
const CLI_PACKAGE = "@pithy-sh/cli";

/**
 * Whether the running binary is the project's own install: inside a `node_modules` under the project. Both
 * sides through `realpath`, because bun's store and a symlinked tmpdir are the ordinary case. A checkout
 * linked in resolves outside the project, and is not this.
 */
export async function runsFromProject(argv1: string, projectDir: string): Promise<boolean> {
  if (argv1 === "") return false;
  const real = (path: string) => realpath(path).catch(() => resolvePath(path));
  const [bin, root] = await Promise.all([real(argv1), real(projectDir)]);
  const below = relative(root, bin);
  if (below === "" || below.startsWith("..") || isAbsolute(below)) return false;
  return below.split(sep).includes("node_modules");
}

/** Classify an installed version against what the registry returned — `unknown` when it returned nothing. */
export function versionState(installed: string, latest: string | null): VersionState {
  if (latest === null) return "unknown";
  return classifyBump(installed, latest) === "none" ? "current" : "outdated";
}

/** Map a Node platform id to a human OS name. */
function osName(platform: NodeJS.Platform): string {
  if (platform === "darwin") return "macOS";
  if (platform === "win32") return "Windows";
  if (platform === "linux") return "Linux";
  return platform;
}

/** Options for {@link buildDoctorReport} — every environment and network dependency is injectable for tests. */
export interface DoctorReportOptions {
  projectDir: string;
  /** Narrow the health block to one Worker, by name or `apps/<dir>` basename. Every Worker when omitted. */
  worker?: string;
  installedVersion?: string;
  fetch?: FetchLike;
  now?: () => number;
  stateFile?: string;
  argv1?: string;
  env?: NodeJS.ProcessEnv;
  homedir?: string;
  os?: { name: string; version: string };
  /** Runtime seam; defaults to {@link detectRuntime}. */
  runtime?: RuntimeInfo;
  node?: string;
  /**
   * Refuse ambient credentials and every network call. Defaults to {@link pithyOffline} over `env`.
   *
   * The flag's route in. Explicit `false` is a caller saying so and the variable does not override it —
   * the same reading `CloudflareConfigOptions.offline` takes, because the two have to agree or a run is
   * offline in one half of itself.
   */
  offline?: boolean;
  /** Shell detection seam; defaults to {@link detectShell}. */
  detectShell?: () => Promise<ShellInfo | null>;
  /** rc-file reader seam; defaults to {@link readRcFile}. */
  readRc?: (path: string) => Promise<string>;
  /** Installed-capability enumerator seam; defaults to scanning `node_modules/@pithy-sh/*`. */
  installedCapabilities?: (projectDir: string) => Promise<{ name: string; version: string }[]>;
  /** Declared-dependency reader seam; defaults to {@link declaredSpecs} over every workspace member's manifest. */
  declaredSpecs?: (projectDir: string) => Promise<DeclaredSpec[]>;
  /** Project-config loader seam; defaults to {@link loadProject} (a `NotFoundError` marks "outside a project"). */
  loadProject?: (projectDir: string) => Promise<ProjectConfig>;
  /**
   * Worker-set resolver seam, **told which environment to compose for**; defaults to
   * {@link resolveWorkersFor}. There is no resolver here for no environment.
   *
   * Called once for `dev`, over the set `--worker` names — the Workers the report lists. Then once per Worker
   * per environment, narrowed to that Worker by name, so a sibling whose config throws for an environment
   * costs its own answers and not this Worker's.
   */
  resolveWorkersFor?: (
    environment: string,
    options: { projectDir: string; worker?: string },
  ) => Promise<ResolvedWorker[]>;
  /** Health plan-builder seam, forwarded to {@link buildProjectHealth}. */
  buildPlan?: (options: BuildReconcilePlanOptions) => Promise<ReconcilePlan>;
  /** Migration-ledger seam, called once per Worker per environment the migration check answers. */
  readLedger?: BuildReconcilePlanOptions["readLedger"];
  /**
   * Capability-resolution seam, forwarded to {@link buildProjectHealth}. Defaults to the real check.
   *
   * Forwarded for the reason `buildPlan` and `readLedger` are: without it a test can only reach the
   * capability-reach finding by hand-writing one into the finished report, and a hand-written report
   * carries a hand-written `health.ok` beside it — which is what a caller of {@link doctorExitCode} then
   * answers to. The exit assertion is satisfied by the literal rather than by the finding, and reads as
   * coverage of a chain nothing exercised. With the seam the derivation at `health.ts` runs for real.
   */
  readCapabilityReach?: ReadCapabilityReach;
  /**
   * Cloudflare-credential probe seam; defaults to {@link checkCloudflareAccess}. Injected so unit tests
   * never call out. It takes no project directory: the credentials are account-scoped, so the
   * answer is the same in every checkout on this machine.
   */
  checkCloudflare?: () => Promise<CloudflareAccess>;
  /** Project-name probe seam; defaults to {@link checkProjectName}. Injected so unit tests never call out. */
  checkProjectName?: (projectDir: string) => Promise<ProjectNameCheck | null>;
  /** Worker-name agreement seam; defaults to {@link checkWorkerNames}. Reads files only — no account call. */
  checkWorkerNames?: (projectDir: string) => Promise<WorkerNameCheck>;
  /** Self-binding seam; defaults to {@link checkSelfBinding}. Reads files only — no account call. */
  checkSelfBinding?: (projectDir: string) => Promise<SelfBindingCheck>;
  /** Declared-name seam; defaults to {@link checkDeclaredNames}. Reads files and composes, never an account. */
  checkDeclaredNames?: (projectDir: string) => Promise<DeclaredNamesCheck>;
  /** Service-binding seam; defaults to {@link checkServiceBindings}. Reads files only — no account call. */
  checkServiceBindings?: (projectDir: string) => Promise<ServiceBindingsCheck>;
  /** Kit-host binding seam; defaults to {@link checkHostBindings}. Reads files only — no account call. */
  checkHostBindings?: (projectDir: string) => Promise<HostBindingsCheck>;
  /** Feature rate-limit range seam; defaults to {@link checkFeatureRatelimitIds}. Reads files only. */
  checkFeatureRatelimitIds?: (projectDir: string) => Promise<FeatureRatelimitIdsCheck>;
  /** Biome `files.includes` seam; defaults to {@link checkBiomeIncludes}. Reads files only. */
  checkBiomeIncludes?: (projectDir: string) => Promise<BiomeIncludesCheck>;
  /**
   * AI client seam; defaults to {@link checkDocsMcp}. Reads files only — but files in the operator's own
   * home, which is why every test builds from `doctorHarness` and never lets the real one run.
   */
  checkDocsMcp?: (projectDir: string) => Promise<DocsMcpCheck>;
  /** Workers test config seam; defaults to {@link checkTestBindings} over the resolved Workers. Reads files only. */
  checkTestBindings?: (scope: {
    projectDir: string;
    workers: readonly TestBindingsWorker[];
  }) => Promise<TestBindingsCheck>;
  /** Root-import seam; defaults to {@link checkRootImports}. Reads files only. */
  checkRootImports?: (projectDir: string) => Promise<RootImportsCheck>;
  /** Expo React seam; defaults to {@link checkExpoReact}. Reads files only. */
  checkExpoReact?: (projectDir: string) => Promise<ExpoReactCheck>;
  /** `hysnappy` alias seam; defaults to {@link checkSnappyAliases}. Reads each Worker's config and wrangler.jsonc. */
  checkSnappyAliases?: (projectDir: string) => Promise<SnappyAliasCheck>;
  /** Local lakehouse seam; defaults to {@link checkLocalLakehouse}. Reads files and each Worker's config. */
  checkLocalLakehouse?: (projectDir: string) => Promise<LocalLakehouseCheck>;
  /** Kept-snapshots seam; defaults to {@link checkKeptSnapshots}. Reads each Worker's config. */
  checkKeptSnapshots?: (projectDir: string) => Promise<KeptSnapshotsCheck>;
  /** Duplicate-capability seam; defaults to {@link checkDuplicateCapabilities}. Reads files only. */
  checkDuplicateCapabilities?: (projectDir: string) => Promise<DuplicateCapabilitiesCheck>;
  /** Var-stanza seam; defaults to {@link checkVarStanzas}. Reads files, and each Worker's `pithy.config.ts`. */
  checkVarStanzas?: (projectDir: string) => Promise<VarStanzasCheck>;
  /** Environment-declaration seam; defaults to {@link checkEnvironments}. Reads files only — no account call. */
  checkEnvironments?: (projectDir: string) => Promise<EnvironmentsCheck>;
  /**
   * Environment-inheritance seam; defaults to {@link checkEnvironmentInheritance}. Reads files only — the
   * same `wrangler.jsonc` the seam above reads, asked what is inside a stanza rather than which exist.
   */
  checkEnvironmentInheritance?: (projectDir: string) => Promise<EnvironmentInheritanceCheck>;
  /**
   * Turnstile sitekey seam; defaults to {@link checkTurnstileSitekeys}. Files and each Worker's composition per
   * environment — no account call. Handed the compositions this report took, when it took them.
   */
  checkTurnstileSitekeys?: (projectDir: string, options?: TurnstileSitekeysOptions) => Promise<TurnstileSitekeysCheck>;
  /**
   * Support search-index seam; defaults to {@link checkSupportSearchTriggers}. One `sqlite_master` read per
   * deployed environment whose composition turns `search.fts` on, and none at all otherwise.
   */
  checkSupportSearchTriggers?: (options: SupportSearchTriggersOptions) => Promise<SupportSearchTriggersCheck>;
  /**
   * Declared-secret-table seam; defaults to {@link checkSecretTables}. Reads row counts and key versions out of
   * each environment's vault — never a value — and nothing at all on a project that declares no table.
   */
  checkSecretTables?: (options: SecretTablesOptions) => Promise<SecretTablesCheck>;
  /**
   * Rotation-ledger seam; defaults to {@link checkSecretRotations}. Reads each deployed environment's newest
   * closed rotation attempt per declared secret, through the status read — a name, an instant and a code.
   */
  checkSecretRotations?: (options: SecretRotationsOptions) => Promise<SecretRotationsCheck>;
  /**
   * Payments allowances seam; defaults to {@link checkPaymentsAllowances}. One `SELECT` per deployed
   * environment whose composition includes payments, and none at all otherwise.
   */
  checkPaymentsAllowances?: (options: PaymentsAllowancesOptions) => Promise<PaymentsAllowancesCheck>;
  /**
   * Audit sinks seam; defaults to {@link checkAuditSinks}. One secrets-manager question per deployed environment
   * per distinct sink token, and none at all for a project that ships nothing.
   */
  checkAuditSinks?: (options: AuditSinksOptions) => Promise<AuditSinksCheck>;
  /**
   * Retention seam; defaults to {@link checkRetention}. One count per deployed environment per Worker composing the
   * control plane, and none at all for a project that composes neither a block nor the control plane.
   */
  checkRetention?: (options: RetentionOptions) => Promise<RetentionCheck>;
  /** Origin-declaration seam; defaults to {@link checkOrigins}. Reads files only — no account call. */
  checkOrigins?: (projectDir: string) => Promise<OriginsCheck>;
  /** App-Workflow binding seam; defaults to {@link checkWorkflows}. Reads files only — no account call. */
  checkWorkflows?: (projectDir: string) => Promise<WorkflowsCheck>;
  /** Attestation-mode seam; defaults to {@link checkAttestation}. Reads each composition — no account call. */
  checkAttestation?: (options: AttestationModeOptions) => Promise<AttestationCheck>;
  /** Guest sign-in seam; defaults to {@link checkGuestSignIn}. Reads each composition — no account call. */
  checkGuestSignIn?: (options: AttestationModeOptions) => Promise<GuestSignInCheck>;
  /**
   * Dev-login preference seam; defaults to {@link checkDevPreferences} resolved against the same `homedir`
   * and `env` the config directory is, so the line can never name a path this report did not resolve.
   */
  checkDevPreferences?: (projectDir: string) => Promise<DevPreferencesCheck | null>;
  /**
   * Port-registry seam; defaults to {@link checkPortsRegistry} resolved against the same `homedir` and
   * `env` the config directory is, so the line can never name a path this report did not resolve.
   */
  checkPortsRegistry?: (projectDir: string) => Promise<PortsRegistryCheck>;
  /** Seam: whether this checkout has been set up. Defaults to whether its `.dev.config.json` exists. */
  checkoutSetUp?: (projectDir: string) => boolean;
  /**
   * Seam: whether this checkout holds a local D1 store at all. Defaults to whether `.wrangler/state/v3/d1`
   * exists. With none, `dev`'s migrations and secret tables are not set up, and neither is read.
   */
  localStore?: (projectDir: string) => boolean;
  /** Seam: whether this project's secrets are in the file they belong in, without loading real configs. */
  checkDevSecrets?: (projectDir: string) => Promise<DevSecretsCheck | null>;
  /** Seam: whether every declared environment binds the Secrets Store entries its Worker reads. */
  checkSecretBindings?: (projectDir: string) => Promise<SecretBindingsCheck | null>;
  /**
   * Seam: whether every declared environment's `pithy.config.ts` loads. Defaults to a projection of the
   * one applicability sweep the two seams above also read, so a test that stubs those and not this one
   * still costs nothing — the real resolution is lazy and nothing forces it.
   */
  checkEnvironmentConfigs?: (projectDir: string) => Promise<EnvironmentConfigsCheck>;
  /** Seam: what this project's `.dev.vars.local` files carry that nothing else declares. */
  checkDevVarsLocal?: (projectDir: string) => Promise<DevVarsLocalCheck | null>;
  /**
   * Seam: whether each Worker's generated `.dev.vars` carries anything, and what the root one is
   * holding that nothing reads. Resolved against the same `homedir` and `env` every other per-project
   * path in this report is, so the file it names can never be one this report did not resolve.
   */
  checkDevVars?: (projectDir: string) => Promise<DevVarsCheck | null>;
  /**
   * Settings-check seam; defaults to {@link doctorSettingsCheck} bound to this run's account and offline
   * mode. It takes the resolved Workers rather than a directory, because the checks hang off the composed
   * `Capability` instances this report already holds — nothing here re-enumerates `apps/`, so
   * `--worker <name>` narrows this block exactly as it narrows the health block.
   *
   * **Every Worker as composed for every environment**, `dev`'s first: one Worker appears once per
   * environment it composes for. A capability's options can differ by environment, so each environment's
   * instance is judged, and never one composition's instance for all of them.
   */
  checkSettings?: (options: {
    projectDir: string;
    workers: readonly ResolvedWorker[];
  }) => Promise<SettingsCheck | null>;
  /**
   * Local-delivery seam; defaults to {@link checkLocalDelivery} over the same resolved Workers. Like the
   * settings probe it takes the composition rather than a directory, so nothing here re-enumerates
   * `apps/` and `--worker <name>` narrows it the same way.
   */
  /** Shared-runtime seam; defaults to {@link checkSharedRuntimes} over every workspace member. */
  checkSharedRuntimes?: (projectDir: string) => SharedRuntimesCheck | Promise<SharedRuntimesCheck>;
  checkLocalDelivery?: (options: {
    projectDir: string;
    workers: readonly ResolvedWorker[];
  }) => Promise<LocalDeliveryCheck | null>;
  /**
   * Dev-secrets location seam; defaults to {@link checkDevSecretsLocation} resolved against the same
   * `homedir` and `env` the config directory is, so the line can never name a path this report did not
   * resolve.
   */
  checkDevSecretsFile?: (projectDir: string) => Promise<DevSecretsLocationCheck | null>;
}

/**
 * Enumerate installed `@pithy-sh/*` packages (excluding the CLI itself) with their versions, name-sorted.
 *
 * **Across every workspace member, because a capability belongs to the Worker composing it.** A project
 * that declares one only where it is used installs it under that member's own `node_modules`, and a
 * root-only read would report "all up to date" about packages it never saw. The members come from
 * {@link workspaceMembers}, the same set `pithy upgrade --packages` moves, and are read before any Worker is
 * resolved.
 *
 * The **first** version found for a name wins, root first, so a listing stays one row per package. Two
 * members pinning one capability differently is a real thing this cannot say.
 */
export async function installedCapabilityVersions(projectDir: string): Promise<{ name: string; version: string }[]> {
  const found = new Map<string, string>();
  for (const member of await workspaceMembers(projectDir)) {
    const dir = join(projectDir, member);
    const scopeDir = join(dir, "node_modules", "@pithy-sh");
    let entries: string[];
    try {
      entries = await readdir(scopeDir);
    } catch {
      continue; // nothing installed here
    }
    for (const entry of entries) {
      if (entry === "cli") continue; // the CLI binary is the top block, not a project capability
      const name = `@pithy-sh/${entry}`;
      if (found.has(name)) continue;
      try {
        const raw = await readFile(join(scopeDir, entry, "package.json"), "utf8");
        const version = (JSON.parse(raw) as { version?: string }).version;
        if (typeof version === "string") found.set(name, version);
      } catch {
        // No package.json / unreadable — skip it.
      }
    }
  }
  return [...found].map(([name, version]) => ({ name, version })).sort((a, b) => a.name.localeCompare(b.name));
}

/** Build the full structured report — always querying the registry fresh (doctor bypasses the notifier cache). */
/**
 * The settings verdict when the probe itself never ran — the root config states no name, a Worker's
 * `pithy.config.ts` would not import, the seam threw.
 *
 * Not `null`, which is the documented shape for "no composed capability declares a check": an agent
 * reading that after a config that would not load concludes this project has no settings questions.
 * And the account tier is `not-declared` rather than `unreachable`, because nothing here reached for an
 * account — a local failure rendered as one Cloudflare caused sends the reader to the wrong machine.
 */
function settingsNotRun(): SettingsCheck {
  return {
    state: "could-not-check",
    account: { state: "skipped", reason: "not-declared" },
    checked: [],
    findings: [],
    unchecked: [],
  };
}

export async function buildDoctorReport(options: DoctorReportOptions): Promise<DoctorReport> {
  const installed = options.installedVersion ?? VERSION;
  const env = options.env ?? process.env;
  const argv1 = options.argv1 ?? process.argv[1] ?? "";
  const installer = detectInstaller(argv1);
  const doFetch = options.fetch ?? (globalThis.fetch as unknown as FetchLike);
  const now = options.now ?? Date.now;
  const file = options.stateFile ?? stateFilePath();
  const detect = options.detectShell ?? (() => detectShell());
  const readRc = options.readRc ?? readRcFile;
  const listCapabilities = options.installedCapabilities ?? installedCapabilityVersions;
  // The account this project belongs to, read before the probe so `doctor` reports on the credentials
  // this project's own commands resolve. Outside a project there is none, and the unnamed file is the
  // right answer — a config that will not load is what the `Project:` line is for, not this one.
  const account = await projectCloudflareAccount(options.projectDir).catch(() => null);
  // Resolved once, here, and handed down. Every consumer of it below is asking the same question, and a
  // report that computed it twice could answer differently in its own two halves.
  const offline = options.offline ?? pithyOffline(env);
  // Whether the checkout holds a local D1 store, asked before any check runs: opening Miniflare over a store
  // that does not exist creates it, so a read below would turn this run's answer into the next run's failure.
  const localStore = (options.localStore ?? ((dir: string) => existsSync(localDevStorePath(dir))))(options.projectDir);
  const probeCloudflare =
    options.checkCloudflare ??
    (() => checkCloudflareAccess({ ...(options.homedir ? { homedir: options.homedir } : {}), env, account, offline }));
  const probePortsRegistry = (): Promise<PortsRegistryCheck> =>
    (
      options.checkPortsRegistry ??
      ((dir: string) => checkPortsRegistry(dir, { ...(options.homedir ? { homedir: options.homedir } : {}), env }))
    )(options.projectDir);
  const probeProjectName = options.checkProjectName ?? checkProjectName;
  const probeWorkerNames = options.checkWorkerNames ?? checkWorkerNames;
  const probeSelfBinding = options.checkSelfBinding ?? checkSelfBinding;
  const probeDeclaredNames = options.checkDeclaredNames ?? ((projectDir: string) => checkDeclaredNames(projectDir));
  const probeServiceBindings =
    options.checkServiceBindings ?? ((projectDir: string) => checkServiceBindings({ projectDir }));
  const probeHostBindings = options.checkHostBindings ?? ((projectDir: string) => checkHostBindings({ projectDir }));
  const probeFeatureRatelimitIds = options.checkFeatureRatelimitIds ?? checkFeatureRatelimitIds;
  const probeBiomeIncludes = options.checkBiomeIncludes ?? checkBiomeIncludes;
  const probeDocsMcp = options.checkDocsMcp ?? checkDocsMcp;
  const probeTestBindings = options.checkTestBindings ?? checkTestBindings;
  const probeRootImports = options.checkRootImports ?? checkRootImports;
  const probeExpoReact = options.checkExpoReact ?? checkExpoReact;
  const probeLocalLakehouse = options.checkLocalLakehouse ?? ((projectDir: string) => checkLocalLakehouse(projectDir));
  const probeSnappyAliases = options.checkSnappyAliases ?? ((projectDir: string) => checkSnappyAliases(projectDir));
  const probeKeptSnapshots = options.checkKeptSnapshots ?? ((projectDir: string) => checkKeptSnapshots(projectDir));
  const probeDuplicateCapabilities = options.checkDuplicateCapabilities ?? checkDuplicateCapabilities;
  const probeVarStanzas = options.checkVarStanzas ?? ((projectDir: string) => checkVarStanzas(projectDir));
  const probeEnvironments = options.checkEnvironments ?? checkEnvironments;
  const probeEnvironmentInheritance = options.checkEnvironmentInheritance ?? checkEnvironmentInheritance;
  const probeTurnstileSitekeys = options.checkTurnstileSitekeys ?? checkTurnstileSitekeys;
  const probeSupportSearchTriggers = options.checkSupportSearchTriggers ?? checkSupportSearchTriggers;
  const probeSecretTables = options.checkSecretTables ?? checkSecretTables;
  const probeSecretRotations = options.checkSecretRotations ?? checkSecretRotations;
  const probePaymentsAllowances = options.checkPaymentsAllowances ?? checkPaymentsAllowances;
  const probeAuditSinks = options.checkAuditSinks ?? checkAuditSinks;
  const probeRetention = options.checkRetention ?? checkRetention;
  const probeOrigins = options.checkOrigins ?? checkOrigins;
  const probeWorkflows = options.checkWorkflows ?? checkWorkflows;
  const probeAttestation = options.checkAttestation ?? checkAttestation;
  const probeGuestSignIn = options.checkGuestSignIn ?? checkGuestSignIn;
  const probeDevPreferences =
    options.checkDevPreferences ??
    ((dir: string) => checkDevPreferences(dir, { ...(options.homedir ? { homedir: options.homedir } : {}), env }));
  /**
   * What this project's configuration cannot reach, resolved **once for the run**.
   *
   * Both secret checks take it, and each would otherwise resolve its own — which since the per-environment
   * fix costs a fresh import of every Worker's `pithy.config.ts` per declared environment, twice over. The
   * answer cannot differ between them: it is a fact about the project, not about the check asking.
   *
   * Lazy, so a run that reaches neither check (a directory that is not a project) composes nothing.
   */
  let applicability: Promise<SecretApplicability> | undefined;
  const projectApplicability = (dir: string): Promise<SecretApplicability> =>
    (applicability ??= projectSecretApplicability(dir));
  // The project-wide half, because `.dev.secrets.json` holds one value per name for the whole project.
  const probeDevSecrets =
    options.checkDevSecrets ??
    (async (dir: string) =>
      checkDevSecrets({ projectDir: dir, inapplicable: (await projectApplicability(dir)).project }));
  // The third reader of the same resolution, and the one that reports what the other two could not ask.
  // Its own block rather than a footnote in either of theirs: a Worker config that will not load
  // for a declared environment is a fault in its own right and much bigger than a secret listing.
  const probeEnvironmentConfigs =
    options.checkEnvironmentConfigs ??
    (async (dir: string) => checkEnvironmentConfigs(await projectApplicability(dir)));
  // Both halves, because that check's loop is per Worker and per environment — see `secretApplicability`.
  const probeSecretBindings =
    options.checkSecretBindings ??
    (async (dir: string) => checkSecretBindings({ projectDir: dir, inapplicable: await projectApplicability(dir) }));
  const probeDevVarsLocal = options.checkDevVarsLocal ?? ((dir: string) => checkDevVarsLocal({ projectDir: dir }));
  const probeDevVars =
    options.checkDevVars ??
    ((dir: string) =>
      checkDevVars({
        projectDir: dir,
        paths: { ...(options.homedir ? { homedir: options.homedir } : {}), env },
      }));
  const probeSettings =
    options.checkSettings ??
    ((scope: { projectDir: string; workers: readonly ResolvedWorker[] }) =>
      doctorSettingsCheck({
        ...scope,
        // The same account and the same offline decision the `Cloudflare:` block above reports on,
        // resolved once at the top of this function. A settings check that asked a second account would
        // be a second report inside this one.
        account,
        offline,
        ...(options.homedir ? { homedir: options.homedir } : {}),
        env,
      }));
  const probeLocalDelivery =
    options.checkLocalDelivery ??
    ((scope: { projectDir: string; workers: readonly ResolvedWorker[] }) => checkLocalDelivery({ ...scope, env }));
  const probeDevSecretsFile =
    options.checkDevSecretsFile ??
    ((dir: string) => checkDevSecretsLocation(dir, { ...(options.homedir ? { homedir: options.homedir } : {}), env }));

  // Fresh CLI-version check, then persist it into the notifier state (installer detected once when unknown).
  //
  // **Not asked at all when offline.** This one is unauthenticated and reaches npm rather than Cloudflare,
  // so it leaks no credential — but a mode that says no network and then blocks for a
  // DNS timeout on a plane has told the adopter something untrue, and the state it would land in
  // (`unknown`) is the same one a registry outage produces. Skipping it keeps `unknown` meaning one thing
  // per run, which the two version lines then say in the run's own words.
  const cliLatest = offline ? null : await fetchLatestVersion("cli", { fetch: doFetch });
  const state = await readState(file);
  // Discarded on failure, like every read in this command and for the same reason. The notifier
  // cache is bookkeeping for the *next* run — a config directory that will not take a write is exactly
  // the machine somebody runs `doctor` on, and losing the whole report over a file nothing in it reports
  // is the shape this command exists to not have.
  await writeState(file, {
    ...state,
    lastCheck: now(),
    latestVersion: cliLatest?.version ?? state.latestVersion,
    securityFlagged: cliLatest?.securityFlagged ?? state.securityFlagged,
    installer: state.installer === "unknown" ? installer : state.installer,
  }).catch(() => undefined);

  const cli: CliStatus = {
    installed,
    latest: cliLatest?.version ?? null,
    installer,
    state: versionState(installed, cliLatest?.version ?? null),
    upgradeCommand: upgradeCommandFor(installer),
  };

  // Shell / alias. The rc read is the only one in this report that reaches into the adopter's own shell
  // config, and it is the least important line here — so it becomes a state rather than an exception.
  const shell = await detect();
  const alias = await aliasStatus(shell, readRc);

  // Notifier state for display.
  const disabledByEnv = Boolean(env.PITHY_NO_UPDATE_NOTIFIER);
  const disabledByState = state.notifier === false;
  const notifierEnabled = !disabledByEnv && !disabledByState;
  const notifierDisabledBy = disabledByEnv ? "env" : disabledByState ? "state" : null;

  // Credentials are checked whether or not a project loaded: `.dev.vars` is read from the directory, and
  // "are my credentials right" is a question worth answering before `pithy init` as much as after. Asked
  // before the project block, because the migration check reads each deployed environment's ledger only
  // when this run can reach an account — and it has to decide that from the same resolution the
  // `Cloudflare:` line reports, or the two halves of one report disagree about the machine.
  const cloudflare = await probed<CloudflareAccess>(probeCloudflare, {
    state: "probe_failed",
    missing: [],
    tokenStatus: null,
    credentialSplit: null,
  });
  const remoteSkip: RemoteSkip | null = offline
    ? "offline"
    : cloudflare.state === "unconfigured"
      ? "no-credentials"
      : null;

  // Project block — omitted outside a Pithy project.
  let project: ProjectStatus | null = null;
  let projectLoadError: string | null = null;
  // Filled from the resolved Workers below, where the composed capabilities are already in hand — this
  // check needs no file of its own and reaches nothing.
  let extensions: ExtensionsCheck | null = null;
  // Held out of the `try` so the guarded probe below still has the composition to run, even when a later
  // step of the project block threw. The settings checks are adopter code reached through a live
  // `import()`, so they are guarded like every other probe rather than run inside the block.
  let resolvedWorkers: readonly ResolvedWorker[] = [];
  // The same Workers, as composed for every environment the report answers — `dev`'s, then each declared
  // one's. Filled beside `resolvedWorkers`, for the probes below that judge a composition's values.
  let everyComposition: readonly ResolvedWorker[] = [];
  // The one resolution every per-environment composition below comes from, kept for the probes that run after
  // the health block: the Turnstile check reads each environment's widget from it rather than composing
  // again, or composing for none. Unset when the project would not resolve; that probe then composes its own.
  let composeWorkerFor: ComposeWorkerFor | undefined;
  // The same compositions, with the Worker's own config beside them, for the one check that reads a config key.
  let composeResolvedFor:
    | ((worker: { name: string; dir: string }, environment: string) => Promise<ResolvedWorker>)
    | undefined;
  // The deployed environments this project declares, kept for the probes that run after the project block.
  // Empty is a declaration that would not parse, and an empty sweep is the honest answer to it: `Environments:`
  // reports the declaration, and no probe below may invent a name the project did not write.
  let declaredEnvironments: readonly string[] = [];
  // The root config's `name`, for the one probe that asks a secrets manager by it. Null until it loads.
  let rootProjectName: string | null = null;
  // Whether that list is the project's composition or merely the value it was initialized to. An empty
  // list is a legitimate answer and an unresolved one is not, and the settings probe is the one reader
  // that cannot tell them apart on its own: over `[]` it answers `null`, which the JSON contract defines
  // as "no composed capability declares a check". A project whose `pithy.config.ts` would not import
  // would read as one with no settings questions.
  let workersResolved = false;
  // The production policy, for the one question a failing check's `fix` asks of it. See `DoctorReport`.
  let productionEnvironments: readonly string[] = [];
  const load = options.loadProject ?? loadProject;
  const resolve = options.resolveWorkersFor ?? resolveWorkersFor;
  // Set the moment the root config loads, so a `core/not_found` raised *later* (no workers under apps/)
  // is reported as a broken project rather than mistaken for "outside a project".
  let inProject = false;
  try {
    const rootConfig = await load(options.projectDir);
    inProject = true;
    // The deployed environments the migration check answers, beside `dev`. A declaration that will not
    // parse answers none of them rather than a default the project did not write: `Environments:` reports
    // the declaration, and a count under a name nobody declared would answer for an environment that does not exist.
    productionEnvironments = rootConfig.seed?.productionEnvironments ?? [];
    let declared: readonly string[];
    try {
      declared = loadProjectEnvironments(rootConfig);
    } catch {
      declared = [];
    }
    declaredEnvironments = declared;
    rootProjectName = typeof rootConfig.name === "string" ? rootConfig.name : null;
    const installedCaps = await listCapabilities(options.projectDir);
    const packageSpecs = await (options.declaredSpecs ?? declaredSpecs)(options.projectDir);
    const packageManager = await detectPackageManager(options.projectDir);
    // The advice for one outdated package, from the facts `--packages` itself decides by: linked when every
    // declaration of it is, since `--packages` still moves any declaration that is not.
    const adviceFor = async (name: string, latest: LatestInfo): Promise<PackageAdvice> => {
      const specs = packageSpecs.filter((spec) => spec.name === name);
      const linked = await Promise.all(specs.map((spec) => linkedWhereDeclared(options.projectDir, spec)));
      return packageCommand(specs, latest.version, {
        linked: linked.length > 0 && linked.every(Boolean),
        latestDeprecated: latest.deprecated,
        packageManager,
      });
    };
    const capabilities: CapabilityStatus[] = [];
    for (const cap of installedCaps) {
      const unscoped = cap.name.replace("@pithy-sh/", "");
      const latest = offline ? null : await fetchLatestVersion(unscoped, { fetch: doFetch });
      const state = versionState(cap.version, latest?.version ?? null);
      const advice =
        state === "outdated" && latest
          ? await adviceFor(cap.name, latest)
          : { command: null, declaredAs: null, reason: null };
      capabilities.push({ name: cap.name, installed: cap.version, latest: latest?.version ?? null, state, ...advice });
    }
    // **A CLI the project installed is the project's package.** `bun run pithy` runs this copy, and a global
    // install leaves it exactly where it was, so the installer's command printed the same line again. What
    // moves it is what moves the project's other packages. A global CLI keeps its installer's command.
    if (cli.state === "outdated" && cliLatest && (await runsFromProject(argv1, options.projectDir))) {
      const advice = await adviceFor(CLI_PACKAGE, cliLatest);
      if (advice.command !== null) cli.upgradeCommand = advice.command;
    }
    // **`dev`'s composition, and never one for no environment.** The Workers this report lists, and
    // the ones the checks about this machine read: `Local delivery:` is the dev session's.
    const workers = await resolve(LOCAL_ENVIRONMENT, {
      projectDir: options.projectDir,
      ...(options.worker !== undefined ? { worker: options.worker } : {}),
    });
    resolvedWorkers = workers;
    workersResolved = true;
    // Each Worker composed for each environment once, and every per-environment answer below reads that one
    // composition: the migrations and the plan behind each stanza's bindings, the settings each instance is
    // judged on, the extensions it plugs in. Narrowed to the Worker by name, so a sibling's throw costs its
    // own answers; picked by directory, so another Worker's composition is never this one's.
    const compositions = new Map<string, Promise<ResolvedWorker>>();
    const composedFor = (worker: { name: string; dir: string }, environment: string): Promise<ResolvedWorker> => {
      const key = `${environment}\u0000${worker.dir}`;
      const known = compositions.get(key);
      if (known !== undefined) return known;
      const local = environment === LOCAL_ENVIRONMENT ? workers.find((c) => c.dir === worker.dir) : undefined;
      const composition =
        local !== undefined
          ? Promise.resolve(local)
          : resolve(environment, { projectDir: options.projectDir, worker: worker.name }).then((found) => {
              const match = found.find((candidate) => candidate.dir === worker.dir);
              if (match === undefined) throw new ValidationError({ message: `${worker.name} did not resolve.` });
              return match;
            });
      // Held for every later reader; the first one to await it reads the rejection.
      composition.catch(() => undefined);
      compositions.set(key, composition);
      return composition;
    };
    composeWorkerFor = composedFor;
    composeResolvedFor = composedFor;
    // Every composition, in environment order, each Worker once per environment it composed for. Taken
    // here, ahead of the health block that reads the same ones, so the probes below have them however
    // that block ends. An environment a Worker did not compose for contributes nothing: `Environment configs:`
    // names that config and fails the exit, and no other composition stands in for it.
    const composed: ResolvedWorker[] = [];
    for (const environment of [LOCAL_ENVIRONMENT, ...declared.filter((env) => env !== LOCAL_ENVIRONMENT)]) {
      for (const worker of workers) {
        try {
          composed.push(await composedFor(worker, environment));
        } catch {
          // Reported by `Environment configs:` and by this Worker's migrations line.
        }
      }
    }
    everyComposition = composed;
    // Listed once however many environments compose it: a report line, not a count.
    const listed = checkExtensions(composed).extensions;
    extensions = {
      extensions: listed.filter(
        (entry, index) => listed.findIndex((other) => JSON.stringify(other) === JSON.stringify(entry)) === index,
      ),
    };
    const health = await buildProjectHealth({
      projectDir: options.projectDir,
      environments: declared,
      remoteSkip,
      // The same account the `Cloudflare:` block above reports on, resolved once at the top of this
      // function. A doctor that counted pending migrations against one account and named another in the
      // line beside it would be two reports in one.
      account,
      localStore,
      // Each Worker composed for each environment through the same resolver the set above came from, so a
      // test's resolver answers both. Its ledger read is not narrowed: a shared database holds the sibling's
      // rows, so that read refuses and this line says it could not be checked.
      composeWorker: async (worker, environment) => {
        const found = await composedFor(worker, environment);
        // `config` is absent on a test double: a Worker that declines nothing, not a crash in the report.
        return { capabilities: found.capabilities, ...(found.config ? { config: found.config } : {}) };
      },
      workers: workers.map((worker) => ({ name: worker.name, dir: worker.dir })),
      buildPlan: options.buildPlan,
      readLedger: options.readLedger,
      readCapabilityReach: options.readCapabilityReach,
    });
    project = { capabilities, health, dir: options.projectDir };
  } catch (error) {
    if (error instanceof PithyError && !inProject && error.payload.code === "core/not_found") {
      project = null; // outside a Pithy project — omit the Project* lines entirely
    } else if (error instanceof PithyError) {
      // A pithy.config.ts is present but the project could not be read — its config would not load (most often:
      // dependencies not installed), or it holds no Worker to check. Degrade to a toolchain report with an
      // actionable project line rather than aborting: a diagnostic command must still work in exactly the
      // broken-environment case it exists to diagnose. Drives a non-zero exit below.
      projectLoadError = `${error.payload.message} ${error.payload.action ?? ""}`.trim();
    } else {
      throw error; // a genuine CLI bug — keep its stack
    }
  }

  // Every probe below is guarded, and each failure lands on that check's own value. None of them
  // is load-bearing: they are independent questions about one project, and there is no order in which one's
  // answer is a precondition for another's. The credentials probe is the exception in placement only — it
  // runs above the project block, because the migration check decides from it whether a deployed read is
  // attempted — and it is load-bearing for nothing: an unknown answer attempts the read and reports it.
  //
  // The name is different, and it is asked only of a project whose root config actually loaded. It is not a
  // question about the directory, it is a question about a config: "is the `name` in this file still the one
  // every provisioned resource was named under". With no readable config there is no name and no question,
  // and the `Project:` block below already reports which of the two happened. Gated on the same `inProject`
  // that block is written from, so neither can contradict the other about whether a project is here.
  const projectName = inProject
    ? await probed<ProjectNameCheck | null>(() => probeProjectName(options.projectDir), {
        state: "could-not-check",
        project: null,
        misnamed: [],
      })
    : null;
  // The same question one level down, and gated the same way. `checkProjectName` asks whether this
  // project's name still names its resources; this asks whether each Worker's own three names still name
  // one Worker. Files only, so it costs nothing and answers offline.
  const workerNames = inProject
    ? await probed<WorkerNameCheck>(() => probeWorkerNames(options.projectDir), {
        state: "could-not-check",
        mismatches: [],
        reserved: [],
        convention: [],
      })
    : null;
  // The same file, asked what a stanza binds rather than what it is called. Files only, and the whole of
  // it is one declaration held against the stanzas that declaration decides.
  const selfBinding = inProject
    ? await probed<SelfBindingCheck>(() => probeSelfBinding(options.projectDir), {
        state: "could-not-check",
        declared: false,
        missing: [],
      })
    : null;
  // Every declared resource name, held to the one provision composes for that Worker. Files and composition only.
  const declaredNames = inProject
    ? await probed<DeclaredNamesCheck>(() => probeDeclaredNames(options.projectDir), {
        state: "could-not-check",
        mismatches: [],
        unrecognized: [],
      })
    : null;
  // Every app's service bindings, held to the Workers that will be there to answer them. Files only.
  const serviceBindings = inProject
    ? await probed<ServiceBindingsCheck>(() => probeServiceBindings(options.projectDir), {
        state: "could-not-check",
        faults: [],
      })
    : null;
  // Each Workflow binding into a kit host, held to the host that reads the Worker's database. Files only.
  const hostBindings = inProject
    ? await probed<HostBindingsCheck>(() => probeHostBindings(options.projectDir), {
        state: "could-not-check",
        stale: [],
      })
    : null;
  // Every Worker's rate limiters, held to the range features draw from. Files only.
  const featureRatelimitIds = inProject
    ? await probed<FeatureRatelimitIdsCheck>(() => probeFeatureRatelimitIds(options.projectDir), {
        state: "could-not-check",
        findings: [],
      })
    : null;
  // The project's Biome config, held to excluding its directories inside the project and nothing above it. Files only.
  const biomeIncludes = inProject
    ? await probed<BiomeIncludesCheck>(() => probeBiomeIncludes(options.projectDir), {
        state: "could-not-check",
        findings: [],
      })
    : null;
  // Which AI clients on this machine could be reading the docs and are not. Files only, and only
  // files that are already there — a diagnostic never creates one.
  const docsMcp = inProject
    ? await probed<DocsMcpCheck>(() => probeDocsMcp(options.projectDir), {
        state: "could-not-check",
        findings: [],
        clients: [],
      })
    : null;
  // And once more, one level out: the declaration is project-wide, so with no readable config there is
  // nothing to compare each Worker's stanzas to. Files only, so it answers offline like the two above.
  const environments = inProject
    ? await probed<EnvironmentsCheck>(() => probeEnvironments(options.projectDir), {
        state: "could-not-check",
        declared: [],
        drift: [],
      })
    : null;
  // The same stanzas, asked what is inside them. It needs no declaration and no account — a
  // Worker's own `wrangler.jsonc` contradicts itself or it does not — so it is gated on `inProject` alone
  // and answers offline like its neighbors.
  const environmentInheritance = inProject
    ? await probed<EnvironmentInheritanceCheck>(() => probeEnvironmentInheritance(options.projectDir), {
        state: "could-not-check",
        unrepeated: [],
      })
    : null;
  // Where the front end renders no Turnstile widget, and the sitekey vars nothing reads. Files, and each
  // Worker's composition for each environment its build is for — the ones taken above; no account.
  const turnstileSitekeys = inProject
    ? await probed<TurnstileSitekeysCheck>(
        () =>
          probeTurnstileSitekeys(
            options.projectDir,
            composeWorkerFor !== undefined ? { composeWorker: composeWorkerFor } : {},
          ),
        {
          state: "could-not-check",
          stranded: [],
          unrendered: [],
        },
      )
    : null;
  // Where the support full-text index is provisioned with nothing maintaining it. The one check here
  // that reads a deployed database rather than a file, so it takes the same `remoteSkip` the migration lines
  // do and says which environments it therefore did not reach. A project composing no support, or composing
  // it with `search.fts` off, reaches nothing and prints nothing.
  const supportSearchTriggers =
    inProject && workersResolved
      ? await probed<SupportSearchTriggersCheck>(
          () =>
            probeSupportSearchTriggers({
              projectDir: options.projectDir,
              environments: declaredEnvironments,
              workers: resolvedWorkers.map((worker) => ({ name: worker.name, dir: worker.dir })),
              account,
              remoteSkip,
              composeWorker:
                composeWorkerFor ??
                (async (worker, environment) => {
                  const found = await resolve(environment, { projectDir: options.projectDir, worker: worker.name });
                  const match = found.find((candidate) => candidate.dir === worker.dir);
                  if (match === undefined)
                    throw new ValidationError({ message: `${worker.name} did not resolve for ${environment}.` });
                  return { capabilities: match.capabilities };
                }),
            }),
          { state: "could-not-check", environments: [] },
        )
      : null;
  // The declared secret tables, and whether a rotation reached every row. `dev` and every declared
  // environment, each read through its own composition — the same `remoteSkip` the migration lines take.
  const secretTables =
    inProject && workersResolved
      ? await probed<SecretTablesCheck>(
          () =>
            probeSecretTables({
              projectDir: options.projectDir,
              environments: [LOCAL_ENVIRONMENT, ...declaredEnvironments],
              workers: resolvedWorkers.map((worker) => ({ name: worker.name, dir: worker.dir })),
              account,
              remoteSkip,
              localStore,
              composeWorker:
                composeWorkerFor ??
                (async (worker, environment) => {
                  const found = await resolve(environment, { projectDir: options.projectDir, worker: worker.name });
                  const match = found.find((candidate) => candidate.dir === worker.dir);
                  if (match === undefined)
                    throw new ValidationError({ message: `${worker.name} did not resolve for ${environment}.` });
                  return { capabilities: match.capabilities };
                }),
            }),
          { state: "could-not-check", declared: [], environments: [] },
        )
      : null;
  // Whether an unattended rotation failed, per deployed environment. Declared environments only: `dev`
  // has no manager and no cron, so nothing rotates there on its own.
  const secretRotations =
    inProject && workersResolved
      ? await probed<SecretRotationsCheck>(
          () =>
            probeSecretRotations({
              projectDir: options.projectDir,
              environments: declaredEnvironments,
              workers: resolvedWorkers.map((worker) => ({ name: worker.name, dir: worker.dir })),
              account,
              remoteSkip,
              composeWorker:
                composeWorkerFor ??
                (async (worker, environment) => {
                  const found = await resolve(environment, { projectDir: options.projectDir, worker: worker.name });
                  const match = found.find((candidate) => candidate.dir === worker.dir);
                  if (match === undefined)
                    throw new ValidationError({ message: `${worker.name} did not resolve for ${environment}.` });
                  return { capabilities: match.capabilities };
                }),
            }),
          { state: "could-not-check", environments: [] },
        )
      : null;
  // Who holds the whole product, and which meters bind. A deployed read like the support index's, on
  // the same `remoteSkip`, and nothing at all for a project that composes no payments.
  const paymentsAllowances =
    inProject && workersResolved
      ? await probed<PaymentsAllowancesCheck>(
          () =>
            probePaymentsAllowances({
              environments: declaredEnvironments,
              workers: resolvedWorkers.map((worker) => ({ name: worker.name, dir: worker.dir })),
              account,
              remoteSkip,
              composeWorker:
                composeWorkerFor ??
                (async (worker, environment) => {
                  const found = await resolve(environment, { projectDir: options.projectDir, worker: worker.name });
                  const match = found.find((candidate) => candidate.dir === worker.dir);
                  if (match === undefined)
                    throw new ValidationError({ message: `${worker.name} did not resolve for ${environment}.` });
                  return { capabilities: match.capabilities };
                }),
            }),
          { state: "could-not-check", meters: [], environments: [] },
        )
      : null;
  // Where the trail is shipped, and whether each sink's token is set. Nothing for a project that ships nothing.
  const auditSinks =
    inProject && workersResolved && rootProjectName !== null
      ? await probed<AuditSinksCheck>(
          () =>
            probeAuditSinks({
              project: rootProjectName as string,
              environments: declaredEnvironments,
              workers: resolvedWorkers.map((worker) => ({
                name: worker.name,
                dir: worker.dir,
                ...(worker.target?.ownBindings ? { ownBindings: worker.target.ownBindings } : {}),
              })),
              account,
              remoteSkip,
              composeWorker:
                composeWorkerFor ??
                (async (worker, environment) => {
                  const found = await resolve(environment, { projectDir: options.projectDir, worker: worker.name });
                  const match = found.find((candidate) => candidate.dir === worker.dir);
                  if (match === undefined)
                    throw new ValidationError({ message: `${worker.name} did not resolve for ${environment}.` });
                  return { capabilities: match.capabilities };
                }),
            }),
          { state: "could-not-check", sinks: [], secrets: [] },
        )
      : null;
  // A production environment whose auth accepts the documented test assertion, read off each composition.
  const attestation =
    inProject && workersResolved
      ? await probed<AttestationCheck>(
          () =>
            probeAttestation({
              workers: resolvedWorkers.map((worker) => ({ name: worker.name, dir: worker.dir })),
              environments: declaredEnvironments,
              productionEnvironments,
              composeWorker: async (worker, environment) => {
                const match =
                  composeResolvedFor !== undefined
                    ? await composeResolvedFor(worker, environment)
                    : (await resolve(environment, { projectDir: options.projectDir, worker: worker.name })).find(
                        (candidate) => candidate.dir === worker.dir,
                      );
                if (match === undefined)
                  throw new ValidationError({ message: `${worker.name} did not resolve for ${environment}.` });
                return { capabilities: match.capabilities };
              },
            }),
          { state: "could-not-check", findings: [] },
        )
      : null;
  // A production environment where guest sign-in has no gate, read off the same compositions.
  const guestSignIn =
    inProject && workersResolved
      ? await probed<GuestSignInCheck>(
          () =>
            probeGuestSignIn({
              workers: resolvedWorkers.map((worker) => ({ name: worker.name, dir: worker.dir })),
              environments: declaredEnvironments,
              productionEnvironments,
              composeWorker: async (worker, environment) => {
                const match =
                  composeResolvedFor !== undefined
                    ? await composeResolvedFor(worker, environment)
                    : (await resolve(environment, { projectDir: options.projectDir, worker: worker.name })).find(
                        (candidate) => candidate.dir === worker.dir,
                      );
                if (match === undefined)
                  throw new ValidationError({ message: `${worker.name} did not resolve for ${environment}.` });
                return { capabilities: match.capabilities };
              },
            }),
          { state: "could-not-check", findings: [] },
        )
      : null;
  // How long each Worker keeps what it keeps, and every legal hold standing, on the same `remoteSkip`.
  const retention =
    inProject && workersResolved
      ? await probed<RetentionCheck>(
          () =>
            probeRetention({
              environments: declaredEnvironments,
              workers: resolvedWorkers.map((worker) => ({ name: worker.name, dir: worker.dir })),
              account,
              remoteSkip,
              composeWorker: async (worker, environment) => {
                const match =
                  composeResolvedFor !== undefined
                    ? await composeResolvedFor(worker, environment)
                    : (await resolve(environment, { projectDir: options.projectDir, worker: worker.name })).find(
                        (candidate) => candidate.dir === worker.dir,
                      );
                if (match === undefined)
                  throw new ValidationError({ message: `${worker.name} did not resolve for ${environment}.` });
                return { capabilities: match.capabilities, retention: match.config.retention };
              },
            }),
          { state: "could-not-check", workers: [], holds: [] },
        )
      : null;
  // The same declaration, asked the question the block above cannot: comparing a stanza to a declaration
  // never evaluates a config, and a `pithy.config.ts` is code that may load under one environment and
  // throw under another. Files only once more — the composition is taken in this process, and
  // nothing it composes is run.
  //
  // Guarded to *nothing found* rather than to a `could-not-check` member of its own, and that is the
  // honest shape: the resolution behind it never throws, so a throw here is this report's own fault and
  // not a fact about any environment. Claiming a config does not load on the strength of it would send an
  // operator to a file that is fine.
  const environmentConfigs = inProject
    ? await probed<EnvironmentConfigsCheck>(() => probeEnvironmentConfigs(options.projectDir), { unresolved: [] })
    : null;
  // One level further out again, and gated the same way: an environment is declared, and now what is
  // true *about* it — where it answers — must be too. Files only, so it answers offline like the rest.
  const origins = inProject
    ? await probed<OriginsCheck>(() => probeOrigins(options.projectDir), { state: "could-not-check", drift: [] })
    : null;
  // The same shape once more, on the other thing a `pithy.config.ts` declares and a `wrangler.jsonc` has
  // to agree with: the app capability's Workflows and cron. Files only, so it answers offline like the rest.
  const workflows = inProject
    ? await probed<WorkflowsCheck>(() => probeWorkflows(options.projectDir), { state: "could-not-check", drift: [] })
    : null;
  // Gated the same way once more: `dev.json` is keyed by the project's own name, so with no readable config
  // there is no path to resolve and no file to look for. Files only, no account, no seed run.
  const devPreferences = inProject
    ? await probed<DevPreferencesCheck | null>(() => probeDevPreferences(options.projectDir), {
        // The config directory this report already resolved, never a `dev.json` path this run did not
        // compute — resolving that path is what failed. Nothing
        // prints it: the `Dev login:` line drops the path entirely in this state.
        state: "could-not-check",
        path: stateDir({ homedir: options.homedir, env }),
        user: null,
      })
    : null;
  // Gated the same way, and files only: the two `.dev.` files and each Worker's registry. No account, no
  // database, no seed run — so it answers offline, in the project that is not working.
  const devSecrets = inProject ? await checkedProbe(() => probeDevSecrets(options.projectDir)) : null;
  // Gated the same way, and no account: the registry, two `stat` calls, and one `git rev-parse` — the
  // spawn this check was written to avoid, and the only thing that says which of the machine's blocks are
  // this checkout's, since a worktree's directory is not the registry key. Guarded inside the check. It
  // reports a location, so its could-not-check state is simply `null` — see `probePortsRegistry`.
  const portsRegistry = inProject ? await probed<PortsRegistryCheck | null>(() => probePortsRegistry(), null) : null;
  // The same registry, asked about the deployed environments rather than the local file. Files only once
  // more: whether a store *entry* exists is provisioning's question, and this one is whether the stanza
  // that would bind it is there at all.
  const secretBindings = inProject
    ? await probed<SecretBindingsCheck | null>(() => probeSecretBindings(options.projectDir), {
        state: "could-not-check",
        missing: [],
      })
    : null;
  // Gated the same way, and asked separately: this one needs no registry, so it answers for a project
  // that has never composed `secrets` — which is the project most likely to be asking where the file is.
  const devSecretsFile = inProject ? await checkedProbe(() => probeDevSecretsFile(options.projectDir)) : null;
  const devVarsLocal = inProject ? await checkedProbe(() => probeDevVarsLocal(options.projectDir)) : null;
  // Gated the same way, and files only once more: each Worker's generated `.dev.vars` and the root's.
  // No account, no store, no seed run — which matters here more than anywhere, because the state it
  // reports is a project whose Workers cannot start.
  const devVars = inProject ? await checkedProbe(() => probeDevVars(options.projectDir)) : null;
  // The one project check that runs the capabilities' own code. Gated on `inProject` like the rest, and
  // guarded like the rest — a capability's check that throws must cost this report that capability's
  // verdict and nothing else. `could-not-check` here is the whole-probe failure; a single capability's is
  // carried inside the value, as `unchecked`.
  const settings = !inProject
    ? null
    : workersResolved
      ? await probed<SettingsCheck | null>(
          () => probeSettings({ projectDir: options.projectDir, workers: everyComposition }),
          settingsNotRun(),
        )
      : settingsNotRun();

  // The same composition the settings probe runs over, asked the one question `Settings:` does not: not
  // whether the values work, but whether anything this machine sends would actually leave it. Guarded
  // like every other probe, and `null` on a failure — an unanswered delivery question is exactly as
  // silent as a project that composes nothing which sends.
  const localDelivery =
    inProject && workersResolved
      ? await probed<LocalDeliveryCheck | null>(
          () => probeLocalDelivery({ projectDir: options.projectDir, workers: resolvedWorkers }),
          null,
        )
      : null;

  // The project's Workers test config against what each resolved Worker composes. Files only.
  const testBindings =
    inProject && workersResolved
      ? await probed<TestBindingsCheck>(
          () => probeTestBindings({ projectDir: options.projectDir, workers: resolvedWorkers }),
          { state: "could-not-check", missing: [] },
        )
      : null;

  // What the Workers test config imports against what the project root resolves. Files only.
  const rootImports = inProject
    ? await probed<RootImportsCheck>(() => probeRootImports(options.projectDir), {
        state: "could-not-check",
        unresolved: [],
      })
    : null;

  // Each Expo app's React against the renderer its React Native was built from. Files only.
  const expoReact = inProject
    ? await probed<ExpoReactCheck>(() => probeExpoReact(options.projectDir), {
        state: "could-not-check",
        mismatched: [],
      })
    : null;

  // The DuckDB a composed lakehouse runs on under `pithy dev`. Files, and each Worker's config.
  const localLakehouse = inProject
    ? await probed<LocalLakehouseCheck>(() => probeLocalLakehouse(options.projectDir), {
        state: "could-not-check",
        missing: [],
        command: null,
      })
    : null;

  // The lakehouse tables that keep every snapshot. Each Worker's config.
  const keptSnapshots = inProject
    ? await probed<KeptSnapshotsCheck>(() => probeKeptSnapshots(options.projectDir), {
        state: "could-not-check",
        tables: [],
      })
    : null;

  // icebird's alias, in each Worker whose lakehouse schedules. Each Worker's config and wrangler.jsonc.
  const snappyAliases = inProject
    ? await probed<SnappyAliasCheck>(() => probeSnappyAliases(options.projectDir), {
        state: "could-not-check",
        missing: [],
      })
    : null;

  // A capability the root declares at runtime beside a Worker that declares it. Files only.
  const duplicateCapabilities = inProject
    ? await probed<DuplicateCapabilitiesCheck>(() => probeDuplicateCapabilities(options.projectDir), {
        state: "could-not-check",
        duplicates: [],
      })
    : null;

  // Each stanza's vars against the top level's and the Worker's declaration.
  const varStanzas = inProject
    ? await probed<VarStanzasCheck>(() => probeVarStanzas(options.projectDir), {
        state: "could-not-check",
        findings: [],
      })
    : null;

  // One copy of each shared runtime, or several. Cheap — it resolves rather than reading a directory —
  // and it answers a question whose natural symptom is a TypeScript error naming neither the package
  // nor the duplication, which is the kind of thing this command exists to say out loud.
  const sharedRuntimes = inProject
    ? await probed<SharedRuntimesCheck | null>(
        async () =>
          (
            options.checkSharedRuntimes ??
            (async (dir: string) => checkSharedRuntimes({ projectDir: dir, members: await workspaceMembers(dir) }))
          )(options.projectDir),
        null,
      )
    : null;

  return {
    cli,
    shell,
    alias,
    configDir: stateDir({ homedir: options.homedir, env }),
    stateFile: file,
    notifierEnabled,
    notifierDisabledBy,
    project,
    projectLoadError,
    productionEnvironments,
    cloudflare,
    projectName,
    workerNames,
    selfBinding,
    declaredNames,
    serviceBindings,
    hostBindings,
    featureRatelimitIds,
    biomeIncludes,
    snappyAliases,
    docsMcp,
    environments,
    environmentInheritance,
    turnstileSitekeys,
    supportSearchTriggers,
    secretTables,
    secretRotations,
    paymentsAllowances,
    auditSinks,
    retention,
    environmentConfigs,
    origins,
    workflows,
    attestation,
    guestSignIn,
    extensions,
    devPreferences,
    portsRegistry,
    checkoutSetUp: inProject
      ? (options.checkoutSetUp ?? ((dir: string) => existsSync(devConfigPath(dir))))(options.projectDir)
      : null,
    devSecrets,
    secretBindings,
    settings,
    localDelivery,
    testBindings,
    rootImports,
    expoReact,
    localLakehouse,
    keptSnapshots,
    duplicateCapabilities,
    varStanzas,
    sharedRuntimes,
    devSecretsFile,
    devVarsLocal,
    devVars,
    os: options.os ?? { name: osName(osPlatform()), version: osRelease() },
    runtime: options.runtime ?? detectRuntime(),
    node: options.node ?? process.versions.node,
    offline,
  };
}

/**
 * Non-zero exit when a check fails or the project could not load (the CI gate). Toolchain state never fails
 * it. **The gate is {@link doctorFailures}**: every failing check is one entry there, with the reason
 * it gates beside its branch and the command that rights it as `fix`, so the exit and the list `--json`
 * reports cannot disagree.
 */
export function doctorExitCode(report: DoctorReport): number {
  return doctorFailures(report).length > 0 ? 1 : 0;
}

/** Abbreviate a home-relative path to `~/…` for display. */
function tildify(path: string, home: string): string {
  return path === home ? "~" : path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path;
}

/**
 * The width of the paths block's label field — `Config dir: `, `Secrets:    `, `Ports:      `, all twelve.
 *
 * Named because the port listing indents under it, and a continuation that is off by a space reads as a
 * different block. Derived from the longest label rather than typed as twelve, so a longer one moves both.
 */
const PATHS_INDENT = " ".repeat("Config dir: ".length);

/**
 * The `Ports:` line's listing — one row per allocated block, this checkout's first.
 *
 * **Ranges, not block indices.** The index is the registry's own key and is the one form of this fact
 * nobody can act on: a registry written before `BLOCK_SIZE` went to 20 holds entries of both widths, so
 * block 2 and block 4 do not mean what their numbers imply, and the port a developer is actually looking
 * at — the one `pithy dev` refused to bind — appears in neither. Printing the range is what makes a
 * mixed-width registry legible, and it is the form the question arrives in.
 *
 * Own rows are unqualified because there is nothing to disambiguate; every other row names the checkout
 * that holds it, which is the whole answer to "8847, and I don't know why". `← not on disk` trails a
 * row a developer can do something about — see {@link PortsRegistryEntry.onDisk} — and so does
 * `← no worktree`, which names the command that frees it.
 */
function portsRegistryRows(check: PortsRegistryCheck, home: string): string[] {
  const range = (entry: PortsRegistryEntry): string => `${entry.base}–${entry.base + entry.size - 1}`;
  const width = Math.max(0, ...check.entries.map((entry) => range(entry).length));
  return check.entries.map((entry) => {
    const held = entry.own ? entry.branch : `${tildify(entry.root, home)} — ${entry.branch}`;
    const note = !entry.onDisk
      ? "  ← not on disk"
      : entry.orphaned
        ? `  ← no worktree; ${pithyCommand("feature prune")}`
        : "";
    return `${range(entry).padEnd(width)}  ${held}${note}`;
  });
}

/**
 * The `Alias:` line, in all three states.
 *
 * The third one **names the file and nothing else about it**. The reason `readRcFile` raised is
 * carried in `--json`, where a script can read it; here the file is the whole actionable fact, and it is
 * tilde-abbreviated like every other path in this report. What the line must never do is offer
 * `pithy alias` — that command reads the same file and fails on it — so it names the order the two things
 * have to happen in.
 */
function aliasLine(alias: AliasStatus, terse: boolean, home: string): string {
  switch (alias.state) {
    case "installed":
      return terse ? "Alias: installed" : "Alias: installed (`p.` → `pithy`)";
    case "not-installed":
      return terse ? "Alias: not installed" : `Alias: not installed (run \`${pithyCommand("alias")}\`)`;
    case "unknown":
      return `Alias: unknown — can't read ${tildify(alias.rcPath ?? "your shell config", home)}. Fix that first; \`${commandName("alias")}\` reads the same file.`;
  }
}

/**
 * Health lines nest under their Worker's name: a four-space indent plus a 13-wide label column, so a check's
 * content aligns at column 17 and its continuation lines sit flush beneath (docs/CLI.md §5.6).
 */
const HEALTH_LABEL = 13;
const HEALTH_INDENT = " ".repeat(4);
const HEALTH_CONT = " ".repeat(4 + HEALTH_LABEL);
function healthLine(label: string, content: string): string {
  return `${HEALTH_INDENT}${label.padEnd(HEALTH_LABEL)}${content}`;
}

/** One sentence of the `migrations` check: its first line, and the lines that continue it. */
interface MigrationSentence {
  first: string;
  cont: string[];
}

/**
 * One environment's `migrations` sentences, each led by the environment's name — unindented; the
 * caller lays them out under the check's label.
 *
 * **Every sentence is about the environment that leads it, and every command in it names that one.** The
 * name leads every first line, and a continuation line belongs to the
 * environment above it.
 *
 * **A database that could not be read gets its own sentence, and it is not "0 pending"**. The
 * unread databases are named — the only actionable fact — and nothing derived from what the read threw
 * appears, because a D1 failure's own words name an id or a query.
 */
function environmentMigrationLines(
  entry: EnvironmentMigrations,
  productionEnvironments: readonly string[],
  setUp = true,
): MigrationSentence[] {
  const env = entry.env;
  switch (entry.state) {
    case "not-composed":
      return [{ first: `${env}: couldn't be checked — pithy.config.ts does not compose for ${env}`, cont: [] }];
    case "not-provisioned": {
      const named = entry.unprovisioned.map((target) => `${target.binding} (${target.database})`).join(", ");
      return [
        {
          first: `${env}: ${named} not provisioned — ${provisionRemedy(env, productionEnvironments).say((command) => `run: ${command}`)}`,
          cont: [],
        },
      ];
    }
    case "not-set-up":
      return [{ first: `${env}: not set up — run: ${pithyCommand("setup")}`, cont: [] }];
    case "skipped":
      return [
        {
          first:
            entry.reason === "offline"
              ? `${env}: skipped — offline, so no database was read`
              : `${env}: skipped — no Cloudflare credentials, so no database was read`,
          cont: [],
        },
      ];
    case "checked":
      break;
    default:
      entry satisfies never;
      return [];
  }
  const ledger = entry.ledger;
  if (ledger.state === "unavailable") {
    return [
      {
        first: `${env}: couldn't be checked — no database in scope answered`,
        cont: ["The schema may be behind or ahead; this run established neither."],
      },
    ];
  }
  const counted = ledger.state === "read" ? ledger : ledger.counted;
  const sentences: MigrationSentence[] = [];
  if (counted.pending > 0) {
    sentences.push({
      // A checkout nothing has set up is `pithy setup`'s, which migrates along with the rest it lacks.
      first: `${env}: ${counted.pending} pending — run: ${!setUp && env === LOCAL_ENVIRONMENT ? pithyCommand("setup") : pithyCommand("migrate", { flags: { "--env": env } })}`,
      cont: [],
    });
  }
  // The other direction. It is not "N pending" with a
  // different number: nothing is pending, migrate refuses outright, and the remedy is neither `pithy
  // migrate` nor `pithy upgrade`. So it gets its own sentence, written once in `migrations/ledger.ts`
  // and printed here exactly as `pithy migrate` refuses with it — two commands, one wording.
  if (counted.undeclared.length > 0) {
    sentences.push({ first: `${env}: ${describeUndeclared(counted.undeclared)}`, cont: [undeclaredRemedy(env)] });
  }
  if (ledger.state === "partial") {
    const named = ledger.unreadable.map((target) => `${target.binding} (${target.database})`).join(", ");
    sentences.push({
      first: `${env}: couldn't read ${named}`,
      cont: ["Every number above counts the databases that answered, and not those."],
    });
  }
  if (sentences.length === 0) sentences.push({ first: `${env}: none pending, none undeclared ✓`, cont: [] });
  return sentences;
}

/** Whether an environment's answer is a whole read with nothing on either side of it. */
function migrationsLevel(entry: EnvironmentMigrations): boolean {
  return (
    entry.state === "checked" &&
    entry.ledger.state === "read" &&
    entry.ledger.pending === 0 &&
    entry.ledger.undeclared.length === 0
  );
}

/** Whether a Worker has a deployed environment's migrations to report on a Worker every check passed. */
function hasMigrationNotes(worker: WorkerChecks): boolean {
  return worker.migrations.environments.some((entry) => !migrationsLevel(entry));
}

/**
 * The `migrations` check's lines: every environment, `dev` first, each under its own name. The
 * label sits on the first line only; every other environment aligns beneath it, and a sentence's
 * continuation sits two columns further in.
 */
function migrationLines(health: MigrationHealth, productionEnvironments: readonly string[], setUp = true): string[] {
  const lines: string[] = [];
  for (const entry of health.environments) {
    for (const sentence of environmentMigrationLines(entry, productionEnvironments, setUp)) {
      lines.push(healthLine(lines.length === 0 ? "migrations" : "", sentence.first));
      // Two further columns in, so a continuation reads as its environment's and not as the next one's.
      for (const text of sentence.cont) lines.push(`${HEALTH_CONT}  ${text}`);
    }
  }
  return lines;
}

/** One Worker's five check lines. Every check is shown, so a passing one still reads as checked. */
/**
 * The `bindings` lines for a Worker's declined optional bindings.
 *
 * Four states, four sentences, in the house shape: state, then the cause in a comma clause, then the
 * consequence. Each honored decline gets a continuation line rather than a longer first line, because
 * the reason is the adopter's own text and a fixed-width report cannot budget for it.
 *
 * The two refusals name what to do; the stale one names both ways out, because either is correct and
 * only the adopter knows which they meant.
 */
/**
 * Whether the project has something to report that no check failed on — the gate for every green finding.
 *
 * They share it because they share the property that puts them here: each is reported on a project where
 * every check passes, so each needs the health block pushed and the Worker's line uncollapsed, and none of
 * them fails the exit. Gating the block on `ok` alone prints such a finding on every report except the
 * ones it is for.
 */
function projectHasGreenFindings(health: ProjectHealth): boolean {
  // A capability two Workers hold at two versions. Nothing refuses that state, so it never fails
  // `ok` — and without this the one report that carries it is the one report that would not print.
  if (health.capabilityReach.split.length > 0) return true;
  // The project-global comparison joins them on the same rule: a stale `env dev` name never fails `ok`
  // (no command rewrites that stanza).
  const scope = health.bindingScope;
  if (scope.split.length > 0 || scope.divergent.length > 0 || scope.partial) return true;
  // A deployed environment's migrations are the same kind of finding: reported, never gating.
  return health.workers.some(
    (worker) =>
      worker.state !== "unavailable" && (hasBindingNotes(worker) || hasMigrationNotes(worker) || hasScopeNotes(worker)),
  );
}

/** Whether a Worker's checks carry a declined binding or a generated value the kit would now write differently. */
function hasBindingNotes(worker: WorkerChecks): boolean {
  return hasDeclines(worker) || hasGeneratedValues(worker);
}

/** Whether a Worker's checks carry anything to say about a declined binding. */
function hasDeclines(worker: WorkerChecks): boolean {
  const declines = worker.bindings.declinedBindings;
  return declines.state === "invalid" || declines.declines.length > 0;
}

/** Whether a Worker's checks carry anything to say about a generated binding value. */
function hasGeneratedValues(worker: WorkerChecks): boolean {
  const values = worker.bindings.generatedValues;
  return values.state === "invalid" || values.drift.length > 0 || values.stalePins.length > 0;
}

/**
 * The `bindings` lines for a generated value this Worker holds that the kit would derive differently.
 *
 * **Both numbers on the first line, always.** The whole finding is a comparison, and a report naming one
 * side of it sends the reader to a scaffold they would have to generate to learn the other — which is how
 * this went unnoticed for months.
 *
 * The unpinned sentence never says "run" anything, because there is no command: rewriting a generated
 * value re-partitions a live budget, and the adopter's number may be the one they meant. So it names the
 * two ways out and lets them pick — and the pin is what makes this line stop, which the line says, because
 * a finding nobody can settle is a finding everyone learns to scroll past.
 */
function generatedValueLines(values: GeneratedValues): string[] {
  if (values.state === "invalid") {
    return ["`pinnedBindings` in pithy.config.ts cannot be read", `${HEALTH_CONT}${values.problem}`];
  }
  // One finding per value held: a limiter keeping one id in three environments has three to move to, and they belong
  // on one line.
  const held = new Map<string, GeneratedValueDrift[]>();
  for (const entry of values.drift) {
    const key = `${entry.name} ${entry.field} ${entry.actual}`;
    held.set(key, [...(held.get(key) ?? []), entry]);
  }
  const lines = [...held.values()].flatMap((entries) => {
    const [entry] = entries;
    if (entry === undefined) return [];
    const expected = entries.map(({ expected: id, envs }) => `${id} (${envs.join(", ")})`).join(", ");
    const subject = `${entry.name} (${entry.type}) ${entry.field} is ${entry.actual}`;
    return entry.pinnedReason === null
      ? [
          `${subject}, and the kit writes ${expected} today`,
          `${HEALTH_CONT}Limiters on one id count together, in every Worker in the Cloudflare account.`,
          `${HEALTH_CONT}Yours may be deliberate, so nothing rewrites it.`,
          `${HEALTH_CONT}Change it, or name it in pinnedBindings to settle the line.`,
        ]
      : [
          `${subject}, pinned in pithy.config.ts — ${entry.pinnedReason}`,
          `${HEALTH_CONT}The kit writes ${expected} today.`,
        ];
  });
  // A pin whose binding matches the kit, or names nothing this Worker composes. Reported for the reason a
  // stale decline is: accepting the kit's value leaves exactly this state, so a red here could never clear.
  for (const pin of values.stalePins) {
    lines.push(
      `${pin.name} pinned in pithy.config.ts, and nothing about it differs`,
      `${HEALTH_CONT}Nothing is being kept for it. Delete the line, or fix the name.`,
    );
  }
  return lines;
}

/** `envs` is every environment the Worker has, `dev` first — what a decline, which is about all of them, names. */
function declineLines(
  declines: BindingDeclines,
  worker: WorkerDir,
  envs: readonly string[],
  productionEnvironments: readonly string[],
): string[] {
  if (declines.state === "invalid") {
    return ["`declinedBindings` in pithy.config.ts cannot be read", `${HEALTH_CONT}${declines.problem}`];
  }
  return declines.declines.flatMap((decline) => {
    switch (decline.state) {
      case "honored":
        return [
          `${decline.name} (${decline.type}) declined in pithy.config.ts — ${decline.reason}`,
          `${HEALTH_CONT}${decline.capability} takes its optional path.${
            decline.stillPresentIn.length === 0
              ? ""
              : ` Still in wrangler.jsonc for ${decline.stillPresentIn.join(", ")}.`
          }`,
        ];
      case "required":
        return [
          `${decline.name} (${decline.type}) declined in pithy.config.ts, and ${decline.capability} requires it`,
          `${HEALTH_CONT}A required binding is never left out. Remove the line.`,
        ];
      case "undeclinable":
        // The second line has to fit the kind. It said "run provision" for a Durable Object, which is
        // wrong on both halves: no capability exposes a DO provision command, and the reason a Durable
        // Object is refused is the write-once class migration tag, not provisioning.
        return [
          `${decline.name} (${decline.type}) declined in pithy.config.ts, and this kind cannot be declined`,
          `${HEALTH_CONT}${undeclinableReason(decline.type)} ${
            decline.type === "durable_object"
              ? "Remove the line."
              : `${remediesSentence(capabilityProvisionRemedies(decline.capability, worker, envs, productionEnvironments))} Or remove the line.`
          }`,
        ];
      case "unrecognized":
        return [
          `${decline.name} declined in pithy.config.ts, and nothing here declares it`,
          `${HEALTH_CONT}Nothing is being left out for it. Delete the line, or fix the name.`,
        ];
    }
    // Unreachable: the switch covers `BindingDecline` exhaustively. `satisfies never` is what keeps it
    // that way — a fifth decline state stops compiling here rather than silently printing nothing about
    // itself, which for a report whose whole purpose is not being silent would be the worst failure it
    // could have.
    decline satisfies never;
    return [];
  });
}

function workerHealthLines(
  health: WorkerChecks,
  worker: WorkerDir,
  productionEnvironments: readonly string[],
  setUp = true,
  projectDir?: string,
): string[] {
  const lines: string[] = [];

  // First, and above the rest, because it is the only one that means the Worker does not start. Binding
  // drift and a pending migration are things a running Worker has; a missing prerequisite is a
  // `createBackend` refusal at assembly, so every other line below it describes a Worker that is down.
  if (health.prerequisites.ok) {
    lines.push(healthLine("prereqs", "every composed capability has its peers ✓"));
  } else {
    health.prerequisites.missing.forEach((entry, index) => {
      lines.push(
        healthLine(
          index === 0 ? "prereqs" : "",
          `${entry.capability} requires ${entry.requires} — ${addAction(prerequisitePlan(worker, entry.requires, projectDir), (add) => `run: ${add}`)}`,
        ),
      );
    });
    lines.push(`${HEALTH_CONT}This worker will not boot until they are composed.`);
  }

  if (health.config.ok) {
    lines.push(healthLine("config", "parses against every capability schema ✓"));
  } else {
    const [first, ...rest] = health.config.drift;
    lines.push(healthLine("config", `options missing from pithy.config.ts — run \`${upgradeFix(worker)}\``));
    if (first) lines.push(`${HEALTH_CONT}${first.capability}: ${first.keys.join(", ")}`);
    for (const cap of rest) lines.push(`${HEALTH_CONT}${cap.capability}: ${cap.keys.join(", ")}`);
  }

  // **One accumulator, labeled by whether anything has been written yet.** Three lists share the
  // `bindings` label now, and the `index === 0 && previousList.length === 0` arithmetic that carried
  // two of them does not extend to a third — each new list would have to know the length of every list
  // before it. `bindingLine` asks the only question the label actually turns on.
  const bindingLines: string[] = [];
  const bindingLine = (text: string) =>
    bindingLines.push(healthLine(bindingLines.length === 0 ? "bindings" : "", text));

  if (health.bindings.ok) {
    bindingLine("all required bindings present ✓");
  } else {
    for (const binding of health.bindings.missing) {
      bindingLine(
        `${binding.name} (${binding.type}) missing from wrangler.jsonc — run \`${missingBindingFix(worker, binding)}\``,
      );
      bindingLines.push(`${HEALTH_CONT}env: ${binding.envs.join(", ")}`);
    }
    // The other half of a Durable Object binding, and the half that lives in the adopter's code.
    // wrangler resolves `class_name` against the module `main` names, so a class missing there is a
    // deploy this project cannot make — reported under `bindings` because it is one binding written in
    // two files.
    for (const className of health.bindings.missingExports) {
      bindingLine(`${className} not exported from this worker's entry — run \`${upgradeFix(worker)}\``);
    }
  }
  // Declines print whether or not the checks above passed, and that is the whole point: a binding an
  // adopter deliberately left out is invisible on a green report otherwise, and the next person cannot
  // tell "chosen" from "never heard of it".
  const envs = health.migrations.environments.map((entry) => entry.env);
  for (const line of declineLines(health.bindings.declinedBindings, worker, envs, productionEnvironments)) {
    if (line.startsWith(HEALTH_CONT)) bindingLines.push(line);
    else bindingLine(line);
  }
  // And on the same terms, for the same reason one level along: a generated value the kit has since
  // changed its mind about is invisible on a green report, and the only other way to see it is to
  // scaffold a second project and diff it.
  for (const line of generatedValueLines(health.bindings.generatedValues)) {
    if (line.startsWith(HEALTH_CONT)) bindingLines.push(line);
    else bindingLine(line);
  }
  lines.push(...bindingLines);

  // Every environment, whether or not the check passed: `ok` is `dev`'s alone, and a deployed environment
  // behind is reported rather than gated, so it has to print on a passing Worker too.
  lines.push(...migrationLines(health.migrations, productionEnvironments, setUp));

  if (health.entitlements.ok) {
    lines.push(healthLine("entitlements", "no gated route without a provider ✓"));
  } else if (health.entitlements.gap.state === "unavailable") {
    // Not "no gated route" — nothing was read, so nothing is known.
    lines.push(healthLine("entitlements", "couldn't be checked — this worker's source would not scan"));
  } else {
    // Report-only: `pithy upgrade` cannot pick a capability for the adopter, so the line names the fix.
    lines.push(healthLine("entitlements", `gated routes, no provider. ${providerExample(worker, projectDir)}`));
    for (const gate of health.entitlements.gap.gates) lines.push(`${HEALTH_CONT}${gate}`);
  }

  lines.push(...scopeLines(health));
  lines.push(...consentLines(health));
  lines.push(...agentLines(health));

  return lines;
}

/**
 * The `agents` line: which floor this Worker's MCP endpoint admits callers at. Nothing for a Worker that
 * composes no endpoint. An endpoint open to every signed-in user says so in words, every run — it is a decision,
 * and a decision that changes who can drive an agent against the application is one nobody should forget making.
 */
function agentLines(health: WorkerChecks): string[] {
  const { composed, open, floor } = health.agents;
  if (!composed || floor === null) return [];
  if (open === true) {
    return [
      healthLine("agents", "MCP endpoint open to every signed-in user."),
      `${HEALTH_CONT}Set mcp({ floor }) to a power or an entitlement to narrow it. Reported, not failed.`,
    ];
  }
  return [healthLine("agents", `MCP endpoint ${floor} ✓`)];
}

/**
 * The `scopes` lines: this Worker's scope-gated routes against a resolver. Nothing at all for a Worker
 * that composes no gate — the question does not arise there, and a line saying so would be noise on every
 * project that does not run a leaderboard.
 *
 * A denying Worker names every gate, because each is a route answering 403 to everyone and the adopter has
 * to find out which of them they meant to use. The last line says it is reported and not failed, so the
 * report and the exit code cannot be read as disagreeing.
 */
function scopeLines(health: WorkerChecks): string[] {
  const { gates, resolver, denying } = health.scopes;
  if (gates.length === 0) return [];
  if (!denying) {
    const routes = gates.length === 1 ? "1 gated route" : `${gates.length} gated routes`;
    return [healthLine("scopes", `${routes}, resolved by ${resolver ?? "nothing"}'s resolveScopes ✓`)];
  }
  return [
    healthLine("scopes", "gated routes, no scope resolver. Each refuses every caller."),
    ...gates.map((gate) => `${HEALTH_CONT}${gate.capability}: ${gate.route} needs ${gate.scope}`),
    `${HEALTH_CONT}Give auth() a resolveScopes in pithy.config.ts. Reported, not failed.`,
  ];
}

/**
 * The `consent` lines: this Worker's consent purposes against a consent record. Nothing at all for a Worker
 * that processes nothing under consent. One that does, with no record composed, names each purpose and says it is
 * reported and not failed: whether a law requires consent is the adopter's call.
 */
function consentLines(health: WorkerChecks): string[] {
  const { purposes, recorder, unrecorded } = health.consent;
  if (purposes.length === 0) return [];
  if (!unrecorded) {
    const count = purposes.length === 1 ? "1 purpose" : `${purposes.length} purposes`;
    return [healthLine("consent", `${count}, recorded by ${recorder ?? "nothing"} ✓`)];
  }
  return [
    healthLine("consent", "processing under consent, with no consent record."),
    ...purposes.map(
      (entry) => `${HEALTH_CONT}${entry.capability}: ${entry.purpose} runs with no consent record behind it`,
    ),
    `${HEALTH_CONT}Add consent to record and honor it. Reported, not failed.`,
  ];
}

/**
 * Whether a Worker has a scope gate nothing can open, processes under consent with no record, or has an MCP
 * endpoint open to every signed-in user — each reported on a passing Worker, never collapsed.
 */
function hasScopeNotes(worker: WorkerChecks): boolean {
  return worker.scopes.denying || worker.consent.unrecorded || worker.agents.open === true;
}

/**
 * The `Project health` lines — shown only when some Worker is failing a check, grouped one block per Worker.
 * A healthy Worker collapses to a single line: it was checked, and there is nothing to say about it.
 */
/**
 * The `capabilities:` lines — a capability this project composes and has not installed.
 *
 * Beside `manifests:` and above the Workers, because it belongs to neither: the composition is a Worker's
 * and the install is the project's, and the finding is that the two do not line up.
 *
 * **The remedy is `pithy add` here and nowhere near it.** Printed at a package the project *has*, it
 * would install nothing and then rewrite a hand-built `pithy.config.ts`; resolution reaches a per-Worker
 * install rather than reporting one, so what is left in this list is a capability composed and installed nowhere.
 * That is the one state `pithy add`
 * is for, and re-running it is safe on the half that is already done: a registration already in the
 * config is left exactly as the adopter wrote it (`capabilities/add.ts`).
 *
 * **The section's second finding is one capability at two versions**, and it is `shared:`'s
 * sentence one level over — *one thing that should be identical across the project is not*. It prints
 * here rather than there because what disagrees is a package and not a resource, and because the same
 * walk answers both halves: which copy each Worker resolves, and whether that is the same copy.
 *
 * **It prints and it does not fail the exit.** The unreachable half fails it because every `pithy
 * <capability>` command for that capability refuses today; skew refuses nothing, and reddening `doctor`
 * for a project mid-upgrade is a red on a state somebody is in the middle of leaving. The last line says
 * so on screen, the way the `dev` stanza's does in `shared:`, so the section and the exit code cannot be
 * read as disagreeing.
 *
 * **And no `pithy` command is printed, because none of them fixes it.** `pithy add` is the wrong remedy
 * twice over here — the package is installed, and re-running it rewrites a hand-built `pithy.config.ts`
 * to work around an install. The fix is an install, so the line names the two shapes an install can take
 * and leaves the package manager to the adopter.
 */
function capabilityReachLines(reach: CapabilityReachHealth, projectDir?: string): string[] {
  const lines: string[] = [];
  for (const entry of reach.unreachable) {
    lines.push(`${HEALTH_INDENT}${entry.capability} is composed, and ${entry.package} is not installed`);
    lines.push(`${HEALTH_INDENT}  composed by ${entry.workers.join(", ")}`);
    lines.push(`${HEALTH_INDENT}  Nothing resolves it — not the project root, not any Worker's own node_modules — so`);
    lines.push(`${HEALTH_INDENT}  every command that reaches into it refuses, and every check below skips it.`);
    // The command names the first Worker composing it. A capability composed by no Worker names none,
    // and gets no line rather than a command with a placeholder in it.
    const plan = capabilityReachPlan(entry, projectDir);
    if (plan !== null) lines.push(`${HEALTH_INDENT}  ${addAction(plan, (add) => `Run: ${add}`)}`);
  }
  for (const entry of reach.split) {
    const versions = new Set(entry.at.map((where) => where.version)).size;
    lines.push(
      `${HEALTH_INDENT}${entry.capability} is one package for the whole project, and its Workers hold ${versions} versions`,
    );
    for (const where of entry.at) {
      lines.push(`${HEALTH_INDENT}  ${where.worker} resolves ${entry.package} ${where.version}`);
    }
    // "Every pithy command for payments", never "a pithy payments command": the second reads as the
    // command path `pithy payments command`, and `ci/docsCommands.test.ts` is right to fail a doc that
    // pastes one. A line a reader could copy has to be a line that runs.
    lines.push(
      `${HEALTH_INDENT}  Every pithy command for ${entry.capability} plans from the Worker it acts for and loads`,
    );
    lines.push(`${HEALTH_INDENT}  the first copy under apps/, so it can deploy a version it did not plan.`);
    lines.push(`${HEALTH_INDENT}  Install one version: hoist it to the project root, or move every Worker onto it.`);
    lines.push(
      `${HEALTH_INDENT}  Nothing refuses this, so it does not fail the exit. A mid-upgrade project passes through.`,
    );
  }
  return lines;
}

/**
 * **The provision that makes a project-global resource, for a Worker that composes its capability.** A
 * stale stanza's own Worker is not that Worker by being stale — it may declare the binding and compose nothing
 * that owns it, and the provision refuses it. With no composing Worker there is nothing to run, and the line
 * says which kind of Worker it takes.
 */
function destinationLine(
  entry: { capability: string; composing: readonly WorkerDir[] },
  productionEnvironments: readonly string[],
): string {
  const [worker] = entry.composing;
  if (worker === undefined) {
    return `Make the destination if it is not there yet, with ${commandNameOf(`${entry.capability} provision`)} for a Worker that composes ${entry.capability}.`;
  }
  return capabilityProvisionRemedy(entry.capability, worker, undefined, productionEnvironments).say(
    (command) => `Make the destination if it is not there yet: ${command}`,
  );
}

/**
 * The `shared:` lines — a resource the whole project shares that its Workers do not all point at.
 *
 * Above the Workers, beside `manifests:`, because no Worker owns it: the finding *is* that two stanzas
 * disagree, so attributing it to one of them would hide the half that makes it a finding. Every line names
 * the environment and the Worker it came from, which is what turns a report into an edit.
 */
function bindingScopeLines(scope: BindingScopeHealth, productionEnvironments: readonly string[]): string[] {
  const lines: string[] = [];
  for (const entry of scope.split) {
    lines.push(
      `${HEALTH_INDENT}${entry.binding} (${entry.kind}) is one resource for the whole project: ${entry.expected}`,
    );
    for (const stale of entry.stale) {
      lines.push(`${HEALTH_INDENT}  ${stale.worker} env.${stale.env} points at ${stale.name}`);
    }
    const fixable = [
      ...new Set(entry.stale.filter((stale) => stale.env !== LOCAL_ENVIRONMENT).map((stale) => stale.env)),
    ];
    if (fixable.length > 0) {
      lines.push(...carryOverLines(entry, productionEnvironments));
      lines.push(...upgradeFirstLines(entry));
      lines.push(...repointLines(entry, fixable, productionEnvironments));
    }

    // `provision` writes `config.env[<stanza>]` and `dev` is never a declared environment, so no command
    // reaches the top-level stanza. It is also inert: wrangler keys a local D1 on the binding when the
    // entry carries no `database_id`. Said out loud so the line is not read as work left undone.
    if (entry.stale.some((stale) => stale.env === LOCAL_ENVIRONMENT)) {
      lines.push(
        `${HEALTH_INDENT}  No command rewrites env dev, and locally the binding is the address — edit it or leave it.`,
      );
    }
  }
  for (const entry of scope.divergent) {
    lines.push(`${HEALTH_INDENT}${entry.binding} is bound to ${entry.ids.length} different resources`);
    for (const { id, at } of entry.ids) {
      lines.push(`${HEALTH_INDENT}  ${id}: ${at.map((where) => `${where.worker} env.${where.env}`).join(", ")}`);
    }
    lines.push(`${HEALTH_INDENT}  It must be bound identically in every environment.`);
    // The environments the ids were read in, which is the whole difference between this remedy and the
    // split one above. A divergent entry carries `at[].env` for every stanza, so the run lines below are
    // enumerated from data rather than degraded to a `<env>` placeholder nobody can paste.
    const fixable = [
      ...new Set(
        entry.ids.flatMap(({ at }) => at.map((where) => where.env)).filter((env) => env !== LOCAL_ENVIRONMENT),
      ),
    ];
    // …and the remedy is printed only where there is a choice to make. A managed stanza disagreeing with
    // `dev` alone is not "two databases are open and one survives" — it is one database and a local
    // stanza no command rewrites, which the `dev` line below already says. `repointableIds` is the same
    // predicate `bindingScopeHealth` fails the exit on, so the screen and the exit code cannot disagree.
    if (fixable.length > 0 && repointableIds(entry).length > 1) {
      lines.push(...chooseOneLines(entry));
      lines.push(...upgradeFirstLines(entry));
      lines.push(...repointLines(entry, fixable, productionEnvironments));
    }
    if (entry.ids.some(({ at }) => at.some((where) => where.env === LOCAL_ENVIRONMENT))) {
      lines.push(
        `${HEALTH_INDENT}  No command rewrites env dev, and locally the binding is the address — edit it or leave it.`,
      );
    }
  }
  if (scope.partial) {
    lines.push(`${HEALTH_INDENT}Some wiring would not read, so this comparison is partial.`);
  }
  return lines;
}

/**
 * The five facts every remedy below is written from, and the only ones either finding shape carries in
 * common: which namespace the resource lives in, the capability whose `provision` makes it, the one name
 * it is meant to have, the credential a presigned URL is signed against when there is one, and the
 * binding itself.
 *
 * `binding` is the fifth, named here rather than reached for quietly: a divergence is two databases sharing one
 * name, so the only thing that addresses either of
 * them is the binding inside one environment's stanza, and {@link chooseOneLines} has to say which
 * binding that is.
 *
 * Taken structurally off `SplitGlobalBinding` rather than declared a second time — `DivergentGlobalBinding`
 * carries the same five, and a remedy that reads a sixth field has to say so at the seam rather than
 * quietly widen.
 */
type GlobalRemedy = Pick<
  SplitGlobalBinding,
  "kind" | "capability" | "expected" | "credential" | "binding" | "composing"
>;

/** Indent a remedy's sentences to the depth every line under a `shared:` finding sits at. */
function remedy(copy: string[]): string[] {
  return copy.map((line) => `${HEALTH_INDENT}  ${line}`);
}

/**
 * **The page these remedies send an operator to, as a URL and never as a repository path.**
 *
 * The section printed `docs/commands/doctor.md §Carrying the data across`, and for everyone who installed
 * the CLI that pointed at nothing: `packages/cli/package.json` `files` ships `dist`, `src`, `scripts` and
 * `templates`, so `npm pack` carries 918 files and not one of them is under `docs/`. A path into a
 * directory the adopter does not have is the same defect as a command that does not run — it is BLOCKER
 * 1's shape, one indirection along — and the rest of the kit already knew the answer: the notifier prints
 * `Changelog: https://pithy.sh/changelog/<major>.0`, and every `docs/` page carries the site URL it
 * renders at in its own second line. So does this one, and this is that URL.
 *
 * `doctorDocs.test.ts` takes the origin out of `doctor.md`'s own header line and the anchor out of what is
 * printed here, then requires the page to carry a heading that slugifies to it — so a renamed section or a
 * moved page fails CI rather than an adopter's afternoon.
 */
const DOCTOR_PAGE = "https://pithy.sh/docs/cli/commands/doctor";

/** The whole carry-over sequence — the split shape's remedy, where the source is addressed by name. */
const CARRY_OVER_URL = `${DOCTOR_PAGE}#carrying-the-data-across`;

/**
 * The subsection for the divergent shape, where the two databases share one name.
 *
 * A separate anchor rather than the same one, because the addressing is the whole difference: verified
 * against wrangler 4.130.0, `wrangler d1 export <shared-name>` cannot say which of the two is meant and a
 * uuid is refused outright, so `-e <env>` plus the binding is the only form that reaches either.
 */
const ONE_NAME_URL = `${DOCTOR_PAGE}#when-two-databases-answer-to-one-name`;

/**
 * **Why a D1 carry-over is not `export` piped into `execute`, said in the two places it has to be said.**
 *
 * `wrangler d1 export` each old database, then `wrangler d1 execute` it against the expected one, is
 * destructive twice over. `wrangler d1` defaults to **local**:
 * with no `--remote` the export reads `.wrangler/state`, reports `Done!`, exits 0, and the operator runs
 * the repoint underneath it believing production was copied. And with `--remote` the pair still cannot
 * succeed — an export dumps the whole database, `pithy_migrations` and `sqlite_sequence` and explicit row
 * ids included, and the destination already holds every one of those because `pithy email provision`
 * created and migrated it. The execute aborts transactionally on the first `UNIQUE constraint failed`, so
 * the operator's `select count(*)` reads 0 and the whole file rolled back.
 *
 * The form that works is narrow — a table-scoped, schema-less export whose `id` column is dropped and
 * whose `INSERT` carries an upsert clause — and it is a text edit rather than a command. So the terminal
 * says what the job is and sends the operator to the page that carries the sequence, and prints no command
 * it cannot stand behind. A line that names a command must name one that runs,
 * so a job that is not a command does not get to look like one.
 *
 * The URL is a parameter because the two finding shapes send an operator to two different parts of that
 * page — see {@link ONE_NAME_URL}.
 */
function d1CopyIsNotADump(url: string): string[] {
  return [
    `The copy is not an export and an import. A whole dump carries the migration ledger and its`,
    `own row ids, and it aborts against the destination having copied nothing.`,
    `The sequence that works: ${url}`,
  ];
}

/**
 * **Which row wins when two environments suppressed one address.**
 *
 * `email` is `not null unique`, so two environments suppressing one person are two rows that merge into
 * one, and they may disagree about `reason` and about `expiresAt`. "Do not email this person again" is
 * precisely the fact whose strongest form must survive a merge.
 *
 * **The sequence implements the rule.** Each statement carries `ON CONFLICT(email) DO UPDATE … WHERE`,
 * whose predicate is exactly the precedence below, so the copy is order-independent and re-runnable. An
 * `INSERT OR IGNORE` would keep whichever row arrived first, and `email/src/send/suppression.ts` lifts a
 * suppression at the expiry it inherited. This sentence states what that clause does; the decision is
 * still named, because a merge is a decision, but it is not the operator's to carry out by hand.
 *
 * **It leads with the date because that is the clause that fires:** every suppression the kit writes is permanent
 * — `send/runSend.ts`, the unsubscribe
 * callback and the bounce handler all record one with no `expiresAt` — so two *observed* rows agree on
 * that first test and the decision reaches `created_at` every time. Only a `manual` block from the
 * control-plane route carries an expiry, which is why the expiry rule is stated second and stated at all.
 */
const D1_STRICTER_ROW_WINS = [
  `One address suppressed in two of them is two rows that merge into one. The sequence keeps the`,
  `earlier row, unless one of them expires and the other does not — a permanent suppression is never`,
  `replaced by a temporary one. Everything the kit writes is permanent, so it is usually the date.`,
];

/**
 * **The secret that carries the bucket name, and the reads that 404 without it.**
 *
 * `objectStore({ bucket: env.SUPPORT_BUCKET, … })` writes through the binding, and every **presigned**
 * URL is built from the `bucket` field inside the credential bundle instead — `CloudflareR2Manager` takes
 * `bucketName: credentials.bucket`. The two are separate strings, and the repoint moves only the first.
 *
 * **For support the binding is write-only, and that is what these lines have to say.**
 * `attachment/store.ts` and `inbound/ingest.ts` both `bucket.put`; nothing under
 * `packages/support/src` ever calls `bucket.get` or `bucket.head`, and the one read is
 * `store.presignGet`, signed against `credentials.bucket`. So the two halves move independently and each
 * costs something different: leave the secret and every attachment stored *after* the repoint 404s,
 * because it was written to one bucket and is being read from another; update the secret and everything
 * that was never copied is unreachable, because the signature now addresses a bucket it is not in.
 * `media` and `storage` are the same shape read from the other end — both presign against a credential
 * *and* read through the binding — so the general sentence is about which address moves, not about what
 * becomes unreachable.
 *
 * Nothing in the kit writes `support-r2-credentials` — `pithy support provision` explicitly writes no
 * secret, and only `storage` and `media` have provisioners that write theirs — so the operator typed it
 * in and the operator has to retype it. Unlike `media`, whose bucket carries the name its secret
 * already names, support's secret has to move.
 */
function credentialLines(credential: string): string[] {
  return [
    `${credential} names the bucket every presigned URL is signed against, and nothing in the`,
    `kit writes it. An attachment is written through the binding and read back through a signature,`,
    `so the two addresses move separately — leave the secret and everything stored after the repoint`,
    `404s, update it and everything you did not copy is unreachable.`,
  ];
}

/**
 * **What has to happen before the repoint, because the repoint does not do it.**
 *
 * `pithy provision` changes which resource the binding names. It does not move a byte or a row, and the
 * resource it is moving *away from* is the one the app Worker has been reading and writing all along —
 * `EMAIL_SUPPRESSIONS` is bound in the app's env, so the unsubscribe callback wrote every suppression
 * into the per-environment database, and `SUPPORT_BUCKET` is bound there too, so every attachment and
 * every raw message went into the per-environment bucket. The project-global one is the empty side.
 *
 * So the loss is not at the delete, it is at the repoint: an unsubscribed recipient starts receiving mail again
 * the moment the app reads a database that never heard about them. Nothing is deleted and nothing is
 * recoverable by re-running anything.
 *
 * **The bucket half is narrower.** "Every attachment in the old ones becomes unreachable" is what a repoint
 * would do if the binding were the address, and for support it is not: the binding takes every `put` and
 * every read is a presigned URL signed against `credentials.bucket`. The repoint moves the writes; the
 * old attachments stay readable until the secret moves, which is exactly what {@link credentialLines}
 * says. So the r2 sentence names which address moved, and the loss is stated where the second address is.
 *
 * There is no safe automatic path, so this says so and gives the manual one. Pithy will not copy the data:
 * a cross-resource copy under an adopter's own credentials, from a diagnostic, is not a thing `doctor`
 * gets to do on somebody's behalf — and for R2 it is an S3-protocol job the API token cannot even reach.
 *
 * **And the destination may not be there to copy into.** `doctor` reads files and never reaches the
 * account, so it cannot know whether `pithy <capability> provision` has ever run. Where it has not, step
 * one is impossible, the only runnable line left on screen is the repoint — and `pithy provision --env`
 * then creates the project-global resource itself, so the operator lands live on a resource created empty
 * seconds earlier. The command that makes it is named first, for that reason.
 */
function carryOverLines(entry: GlobalRemedy, productionEnvironments: readonly string[]): string[] {
  const destination = destinationLine(entry, productionEnvironments);
  if (entry.kind === "d1") {
    return remedy([
      `Copy the rows across first. The repoint changes which database is read, not what is in it:`,
      `every unsubscribe recorded above stops being honored, and nothing moves it for you.`,
      destination,
      ...d1CopyIsNotADump(CARRY_OVER_URL),
      ...D1_STRICTER_ROW_WINS,
      `The old databases are left where they are.`,
    ]);
  }
  return remedy([
    ...(entry.credential === null
      ? [
          `Copy the objects across first. The repoint changes which bucket is read, not what is in it:`,
          `every object in the old ones becomes unreachable, and nothing moves it for you.`,
        ]
      : [
          `Copy the objects across first. The repoint changes which bucket the binding names, not what`,
          `is in it, and nothing moves the objects for you.`,
        ]),
    destination,
    `Sync each old bucket into ${entry.expected} over R2's S3 endpoint — the API token cannot do it.`,
    ...(entry.credential === null ? [] : credentialLines(entry.credential)),
    `The old buckets are left where they are.`,
  ]);
}

/**
 * **The divergent branch's own remedy, because it is a different job.**
 *
 * A pure divergence is two stanzas already carrying the expected *name* and differing only by
 * `database_id`. The split branch's sentence — export "each old database" and import "against
 * `<expected>`" — names the same string as both source and destination there, and `wrangler d1 export`
 * addresses a database by name or binding and never by id, so as printed it was a database exporting into
 * itself. And its run line degraded to a literal `<env>` placeholder while the entry was carrying
 * `ids[].at[].env` all along.
 *
 * So this says what is actually true of the state: two resources are open, one survives, and **`pithy
 * provision` does not read the ids** — it resolves the expected name on the account and writes whatever
 * that resolves to into every stanza. Which resource that is, is decided by the account rather than by
 * the report, so the operator has to look at the ids, work out which one the name resolves to, and move
 * the other one's contents in before running anything.
 *
 * **And it says how to address them, because a shared name cannot.** Every
 * command in the sequence the split branch points at is `wrangler d1 <verb> <resource-name>`, and a pure
 * divergence is two databases answering to one name. Verified against wrangler 4.130.0: the shared name
 * resolves to neither (`Couldn't find a D1 DB with the name or binding …`), a uuid in its place is refused
 * the same way, and `-e <env>` plus the binding is the only form that reaches one — `getDatabaseByNameOrBinding`
 * matches the binding inside that environment's stanza and uses the `database_id` it finds there. So the
 * branch names that form and sends the operator to the subsection that spells it out.
 */
function chooseOneLines(entry: GlobalRemedy): string[] {
  if (entry.kind === "d1") {
    return remedy([
      `Two databases are open and one survives. ${commandName("provision")} picks it by name, not from the ids`,
      `above: it resolves ${entry.expected} on the account and writes that id into every stanza.`,
      `Decide from the ids which one that is, and copy the other's rows into it first.`,
      `They answer to one name, so no wrangler command can tell them apart by it. Each is reachable`,
      `only through its own stanza — the ${entry.binding} binding under -e <env>, never the shared name.`,
      ...d1CopyIsNotADump(ONE_NAME_URL),
      ...D1_STRICTER_ROW_WINS,
      `The database that loses is left where it is.`,
    ]);
  }
  return remedy([
    `Two buckets are open and one survives. ${commandName("provision")} picks it by name, not from the ids`,
    `above: it resolves ${entry.expected} on the account and writes that name into every stanza.`,
    `Decide from the ids which one that is, and sync the other's objects into it first, over R2's`,
    `S3 endpoint — the API token cannot do it.`,
    ...(entry.credential === null ? [] : credentialLines(entry.credential)),
    `The bucket that loses is left where it is.`,
  ]);
}

/**
 * The runnable half, one line per environment — and, where the resource is reached through a presigned
 * URL, the second command that has to run beside it.
 *
 * `pithy provision --env <env>` moves the binding; it does not touch the credential bundle that names the
 * bucket a signature is built against, and nothing else does either. Two commands per environment, both
 * runnable as printed, rather than one command and a footnote.
 *
 * **`update` is the command for the project that has one, and it is not every project.**
 * `pithy secrets update` refuses a secret that does not exist — `writeSecret` throws
 * `SecretNotFoundError` on a missing entry — and nothing in the kit ever writes `support-r2-credentials`:
 * `pithy support provision` writes no secret, and the name appears in no other command. A project whose
 * attachments were written but never signed-read therefore has none, and the printed line would exit 1 on
 * exactly the project that has the finding. So the alternative is named once, after the runs rather than
 * per environment: it is the same act with the same arguments, and which of the two verbs applies is a
 * fact about the project rather than about the environment.
 */
function repointLines(
  entry: GlobalRemedy,
  environments: string[],
  productionEnvironments: readonly string[],
): string[] {
  const runs = environments.flatMap((env) => [
    `${HEALTH_INDENT}  ${provisionRemedy(env, productionEnvironments).say((command) => `Then run: ${command}`)}`,
    ...(entry.credential === null
      ? []
      : [
          `${HEALTH_INDENT}            ${pithyCommand("secrets update", { args: [entry.credential], flags: { "--env": env } })}`,
        ]),
  ]);
  if (entry.credential === null) return runs;
  return [
    ...runs,
    ...remedy([
      `A project that has never signed a read has no ${entry.credential} to update. There the`,
      `command is ${commandName("secrets create")}, with the same arguments.`,
    ]),
  ];
}

/**
 * **The step the remedy needs under version skew, and nothing when there is none.**
 *
 * `pithy provision` composes the resource name from the *installed manifest*, and this whole check is
 * keyed on the capability's own namer precisely so it still answers when the two disagree — a newer CLI
 * beside an older `@pithy-sh/email` is the ordinary skew, and it is the install most likely to be split.
 * There, `pithy provision --env staging` writes the per-environment name straight back and the next
 * `doctor` reports the same finding. A command printed under a finding must be able to clear it, so
 * the package moves first, and the line says so.
 */
function upgradeFirstLines(entry: { repointable: boolean; package: string }): string[] {
  if (entry.repointable) return [];
  return [
    `Nothing installed declares this binding project-wide, so ${commandName("provision")} would compose`,
    `the per-environment name again. Upgrade ${entry.package} first — its pithy.manifest.json is what`,
    `the writer reads, and this finding is keyed on the capability's own namer instead.`,
  ].map((line) => `${HEALTH_INDENT}  ${line}`);
}

function healthBlock(
  health: ProjectHealth,
  productionEnvironments: readonly string[],
  setUp = true,
  projectDir?: string,
): string {
  const lines = ["Project health:"];
  // First, and above the Workers, because it explains a hole in every one of their blocks: a capability
  // whose manifest could not be read contributes no drift to any check below it, so a project full of
  // them read as healthy and said nothing at all. No Worker owns this — manifests resolve once,
  // from the project root — so it sits at the block's top rather than inside a Worker's section.
  if (!health.manifests.ok) {
    lines.push("  manifests:");
    for (const fault of health.manifests.faults) {
      // Not `healthLine`: a package name is longer than the 13-column label the per-Worker checks use, so
      // it takes the line and its reason indents beneath it.
      lines.push(`${HEALTH_INDENT}${fault.package}: malformed ${fault.file} — reinstall it, or tell its maintainer`);
      for (const line of fault.reason.split("\n")) lines.push(`${HEALTH_INDENT}  ${line}`);
    }
  }
  // Beside the manifest hole and above the shared one, because it explains more than either: a capability
  // that is composed and not installed ships no manifest to any scan, contributes no drift to any Worker's
  // checks, and is the reason a `pithy <capability>` command refused a moment ago.
  // The `split` half is printed on its own count rather than on `ok`, because it deliberately does not
  // fail it — the same shape `shared:` has below, where a `dev` stanza is reported and green.
  if (!health.capabilityReach.ok || health.capabilityReach.split.length > 0) {
    lines.push("  capabilities:");
    lines.push(...capabilityReachLines(health.capabilityReach, projectDir));
  }
  // Beside the manifest hole and for the same reason: it belongs to the project rather than to a Worker,
  // and it explains a disagreement that only exists *between* two of the blocks below.
  if (!health.bindingScope.ok || health.bindingScope.split.length > 0 || health.bindingScope.divergent.length > 0) {
    lines.push("  shared:");
    lines.push(...bindingScopeLines(health.bindingScope, productionEnvironments));
  }
  for (const worker of health.workers) {
    // Not "healthy", and not five empty checks either. Nothing was read about this Worker, so the block
    // says exactly that and names the two files a plan is built from.
    if (worker.state === "unavailable") {
      lines.push(`  ${worker.worker}: couldn't be checked`);
      lines.push(`${HEALTH_INDENT}Its pithy.config.ts or wrangler.jsonc would not read. Nothing below is about it.`);
      continue;
    }
    // A Worker with a decline is never collapsed to one line, even when every check passes. The
    // decline is the fact this Worker's operator most needs to see and the one nothing else records —
    // a `healthy ✓` here is how a deliberate absence becomes indistinguishable from a forgotten one.
    // A generated value the kit would now write differently
    // is the same collapse on the value rather than the absence, so it holds the line open too.
    // And a Worker with an environment whose migrations are not level is never collapsed either: that
    // environment's line is the only place its state is said, and it does not fail `ok`.
    // A gate nothing can open holds it open too: it fails nothing, and this is the only place it is said.
    if (worker.ok && !hasBindingNotes(worker) && !hasMigrationNotes(worker) && !hasScopeNotes(worker)) {
      lines.push(`  ${worker.worker}: healthy ✓`);
      continue;
    }
    lines.push(`  ${worker.worker}:`);
    lines.push(...workerHealthLines(worker, worker.directory, productionEnvironments, setUp, projectDir));
  }
  return lines.join("\n");
}

/**
 * The `Worker names` lines — shown only when a stamp contradicts its directory, grouped one block per
 * Worker, on the health block's shape. A Worker whose names agree says nothing at all: there is no
 * "names fine ✓" line, because unlike a health check this has no per-Worker section to sit in.
 */
/**
 * The `Environments` lines — shown only when a Worker's stanzas and the declaration disagree, grouped one
 * block per Worker, on the health block's shape. A project whose Workers all agree says nothing at all.
 *
 * The declared set leads, because the whole finding is a comparison and a report that names only one side
 * of it makes the reader open the config to learn what it compared against.
 */
function environmentsBlock(check: EnvironmentsCheck): string {
  const lines = [`Environments: ${check.declared.join(", ")}`];
  for (const worker of [...new Set(check.drift.map((drift) => drift.worker))]) {
    lines.push(`  ${worker}:`);
    for (const drift of check.drift.filter((entry) => entry.worker === worker)) {
      lines.push(healthLine(`env.${drift.env}`, describeEnvironmentDrift(drift, check.declared)));
      if (drift.resources.length > 0) lines.push(`${HEALTH_CONT}${drift.resources.join(", ")}`);
    }
  }
  // No command is offered, and that is the point: `pithy` cannot rename a Cloudflare resource, so applying
  // a changed declaration is exactly the thing that must never happen quietly. The two edits are named.
  lines.push(`${HEALTH_INDENT}Make environments in pithy.config.ts and each Worker's env.<name> stanzas agree.`);
  return lines.join("\n");
}

/**
 * The `Environment inheritance:` lines — shown only when a stanza silently goes without something its top
 * level declares.
 *
 * Its own block rather than a line inside `Environments:`, because it is the opposite question about the
 * same file: that block is whether the right stanzas exist, this is what is inside one. A project can pass
 * that one and fail this.
 *
 * Each line carries its own remedy, because each names a different key. The closing sentence is the rule
 * they share, and it is stated as the mechanism rather than as a list of key names: a list here would be a
 * second copy of `NOT_INHERITED_BY_ENVIRONMENTS`, kept in step with nothing.
 */
function environmentInheritanceBlock(check: EnvironmentInheritanceCheck): string {
  return [
    "Environment inheritance:",
    ...describeEnvironmentInheritance(check).map((line) => `  ${line}`),
    `${HEALTH_INDENT}Repetition is the mechanism: a stanza replaces these keys rather than extending them.`,
  ].join("\n");
}

/**
 * The `Turnstile:` lines — shown only when a Worker's front end renders no widget somewhere, or a sitekey var
 * nothing reads is still in a file. The block is the finding; each line carries its own remedy, because a
 * blank sitekey and an environment no sitekey can reach are two facts with two different answers.
 */
function turnstileSitekeysBlock(check: TurnstileSitekeysCheck): string {
  return ["Turnstile:", ...describeTurnstileSitekeys(check).map((line) => `  ${line}`)].join("\n");
}

/**
 * The `Support search:` lines — shown on a drift **and** on a read that did not happen.
 *
 * Both, because the finding this block exists for is silent by nature: a provisioned
 * `pithy_support_search` with no triggers stores every message and indexes none, and nothing else in the
 * kit says so. A skipped read printing nothing would read exactly like the project that is fine.
 */
function supportSearchTriggersBlock(check: SupportSearchTriggersCheck): string {
  return ["Support search:", ...describeSupportSearchTriggers(check).map((line) => `  ${line}`)].join("\n");
}

/**
 * The `Secret tables:` lines — the declared tables, then each environment's key-version answer. It
 * prints in both forms of the report whenever a table is declared: which tables a project holds customers'
 * credentials in is worth one line on a healthy project too.
 */
function secretTablesBlock(check: SecretTablesCheck): string {
  return ["Secret tables:", ...describeSecretTables(check).map((line) => `  ${line}`)].join("\n");
}

/** The `Secret rotations:` block — every environment's answer, and each failed rotation under it. */
function secretRotationsBlock(check: SecretRotationsCheck): string {
  return ["Secret rotations:", ...describeSecretRotations(check).map((line) => `  ${line}`)].join("\n");
}

/** The `Audit sinks:` block — every declared sink, then each deployed environment's answer for each token. */
function auditSinksBlock(check: AuditSinksCheck): string {
  return ["Audit sinks:", ...describeAuditSinks(check).map((line) => `  ${line}`)].join("\n");
}

/** The `Retention:` block — each Worker's effective retention, then each deployed environment's standing holds. */
function retentionBlock(check: RetentionCheck): string {
  return ["Retention:", ...describeRetention(check).map((line) => `  ${line}`)].join("\n");
}

/**
 * The `Payments allowances:` lines — each meter, then each environment's unrestricted subjects.
 *
 * Printed whenever payments is composed and the report is verbose, and it makes the report verbose by itself
 * when a subject is unrestricted or a read did not land: the largest grant the kit has is never something a
 * terse report may leave out.
 */
function paymentsAllowancesBlock(check: PaymentsAllowancesCheck): string {
  return ["Payments allowances:", ...describePaymentsAllowances(check).map((line) => `  ${line}`)].join("\n");
}

/**
 * The `Environment configs:` lines — shown only when a declared environment's `pithy.config.ts` throws
 * when it is composed. Silence is the healthy answer, as everywhere in this half of the report.
 *
 * One line per environment on the health block's shape, with the config's own action beneath the problem
 * — the form every `PithyError` renders in, and the one `Settings:` uses for the same reason.
 *
 * **The closing line is the finding's real size.** The report reaches this because
 * `projectSecretApplicability` had to compose every environment to decide which secrets apply, so the
 * temptation is to describe it as a narrower secret list. It is not: `pithy deploy`, `pithy migrate`,
 * `pithy provision` and `pithy dev` all evaluate that same config, and every one of them fails the way
 * this did. The narrowed lists further down are the smallest consequence, not the finding.
 */
function environmentConfigsBlock(check: EnvironmentConfigsCheck): string {
  const lines = ["Environment configs:"];
  for (const { environment, reason } of check.unresolved) {
    lines.push(healthLine(`env.${environment}`, "pithy.config.ts throws when it is composed"));
    lines.push(`${HEALTH_CONT}${reason}`);
  }
  lines.push(`${HEALTH_INDENT}Every command that composes ${environmentList(check)} fails the same way.`);
  return lines.join("\n");
}

/** The environments the block just named, for its closing sentence. */
function environmentList(check: EnvironmentConfigsCheck): string {
  return check.unresolved.map((entry) => entry.environment).join(", ");
}

/**
 * The `Origins` lines — shown only when an environment serves an origin its config does not name, grouped
 * one block per Worker, on the health block's shape.
 *
 * The block offers no command of its own, on the same rule the environments block above states: which
 * hostname an environment answers on is the adopter's to declare, and whether the `workers.dev` subdomain
 * should stay open is a decision rather than a default. Each drift's own sentence names the edit and the
 * file it goes in — and exactly one of the three names a command, because exactly one has one: a route
 * missing from a `domains` declaration is derived, so `pithy worker sync` writes it.
 */
function originsBlock(check: OriginsCheck): string {
  const lines = ["Origins:"];
  for (const worker of [...new Set(check.drift.map((drift) => drift.worker))]) {
    lines.push(`  ${worker}:`);
    for (const drift of check.drift.filter((entry) => entry.worker === worker)) {
      lines.push(healthLine(`env.${drift.env}`, describeOriginDrift(drift)));
    }
  }
  return lines.join("\n");
}

/**
 * The `Workflows:` lines — shown only when an environment's stanza does not bind what its Worker's app
 * capability declares, grouped one block per Worker, on the same shape as the block above.
 *
 * One command answers every `unsynced-stanza` line in it, and each drift's own sentence names it — the
 * block adds no trailing remedy of its own, because the other fault has a different one: a declaration
 * that cannot be reduced to a stanza is fixed in `pithy.config.ts`, and no command can write it.
 */
function attestationBlock(check: AttestationCheck): string {
  return ["Attestation:", ...check.findings.map((finding) => `  ${describeTestAttestation(finding)}`)].join("\n");
}

/** The `Guest sign-in:` lines, one per Worker and production environment with no gate. */
function guestSignInBlock(check: GuestSignInCheck): string {
  return ["Guest sign-in:", ...check.findings.map((finding) => `  ${describeGuestSignIn(finding)}`)].join("\n");
}

function workflowsBlock(check: WorkflowsCheck): string {
  const lines = ["Workflows:"];
  for (const worker of [...new Set(check.drift.map((drift) => drift.worker))]) {
    lines.push(`  ${worker}:`);
    for (const drift of check.drift.filter((entry) => entry.worker === worker)) {
      lines.push(healthLine(`env.${drift.env}`, describeWorkflowDrift(drift)));
    }
  }
  return lines.join("\n");
}

/**
 * The `Capability extensions:` lines — what an adopter plugged into a capability, grouped per Worker.
 *
 * The only block in this report that is not a finding, and shown whenever there is anything to show
 * rather than only when something is wrong. That is deliberate: an extension is a deliberate act, so
 * there is no fault to report — and it is also the only place a composed Better Auth plugin has a name
 * outside the source of `pithy.config.ts`, which is what makes its absence from a report a problem and
 * its presence not one.
 */
function extensionsBlock(check: ExtensionsCheck): string {
  const lines = ["Capability extensions:"];
  for (const worker of [...new Set(check.extensions.map((entry) => entry.worker))]) {
    lines.push(`  ${worker}:`);
    for (const entry of check.extensions.filter((candidate) => candidate.worker === worker)) {
      lines.push(`    ${describeExtension(entry)}`);
    }
  }
  return lines.join("\n");
}

/**
 * The `Secret bindings:` lines — shown only when a declared environment does not bind a
 * `cf-secrets-store` secret its Worker reads.
 *
 * Its own block rather than a line inside `Dev secrets:`, because it is about the opposite half of the
 * project: that block is the machine-local file, this is the stanza a *deployed* Worker boots against.
 * A single command answers every line in it, which is why the lines group per Worker-and-environment.
 */
/**
 * The `Settings:` lines — whether each composed capability's settings work, grouped per Worker on the
 * health block's shape.
 *
 * **It prints on a healthy project too, and in the terse form.** Every other finding block here is the
 * finding, so silence means nothing is wrong; this one has a third answer that silence cannot carry. An
 * account tier nobody could reach established nothing, and a report that said nothing about it would be
 * read as a pass — which is the one thing this check must never be. So a clean run collapses to one line
 * that says the checks ran, and any run that skipped the account says so out loud.
 *
 * A capability whose own check threw is named with the tier that failed, never folded into the findings:
 * "could not be run" is not "nothing to fix", and the exit gate reads only the findings.
 */
function settingsBlock(check: SettingsCheck): string {
  // "The account was never asked" is a pass only when nothing wanted to ask it.
  const accountSettled = check.account.state === "checked" || check.account.reason === "not-declared";
  if (check.state === "ok" && accountSettled) return "Settings: every composed capability's settings work ✓";

  const lines = ["Settings:"];
  const workers = [...new Set([...check.findings, ...check.unchecked].map((entry) => entry.worker))];
  // Nothing was established about anything, because the probe itself did not run. Said as exactly that:
  // the account line below would blame Cloudflare for a project that never got as far as asking it.
  if (workers.length === 0 && check.state === "could-not-check") {
    lines.push(`${HEALTH_INDENT}the checks could not be run, so nothing here was established`);
    return lines.join("\n");
  }
  for (const worker of workers) {
    lines.push(`  ${worker}:`);
    for (const finding of check.findings.filter((entry) => entry.worker === worker)) {
      lines.push(healthLine(finding.capability, settingsProblem(finding)));
      // The action on its own line beneath the problem, which is the shape every PithyError renders in.
      lines.push(`${HEALTH_CONT}${finding.action}`);
    }
    for (const entry of check.unchecked.filter((candidate) => candidate.worker === worker)) {
      lines.push(healthLine(entry.capability, `${entry.tier} checks couldn't be run`));
    }
  }
  if (!accountSettled) lines.push(`${HEALTH_INDENT}${describeSettingsAccount(check.account)}.`);
  return lines.join("\n");
}

/**
 * The `Local delivery:` lines — whether a message sent from this machine leaves it.
 *
 * Every line is {@link deliveryPreflight}'s own, verbatim, because `pithy dev` decides with the same
 * call and the two must not word one verdict twice. Doctor adds the heading and nothing else.
 *
 * It prints in the terse report as well, and never fails the exit. The simulator is a legitimate
 * choice rather than a fault — but a report that said nothing would be read as "of course it sends",
 * which is the assumption that had people waiting on an inbox no local process could have posted to.
 */
function localDeliveryBlock(check: LocalDeliveryCheck): string {
  return ["Local delivery:", ...check.lines.map((line) => `  ${line}`)].join("\n");
}

/**
 * The shared-runtime block, printed only when there is something wrong.
 *
 * Unlike `Local delivery:` beside it, silence here is the right default: "one copy of zod" is the
 * uninteresting answer in every healthy project, and a report that prints a line per thing that is fine
 * is a report nobody reads to the end. `--json` carries it either way, because a script wants the
 * healthy answer as much as the unhealthy one.
 *
 * It does not fail the exit. A duplicate is nearly always a fault, but "nearly" is doing real work: a
 * project may have pinned a second copy deliberately, and this command is not in a position to know.
 * It says what it found and names the fix.
 */
function sharedRuntimesBlock(check: SharedRuntimesCheck): string {
  const lines = ["Shared runtimes:", `  ${describeSharedRuntimes(check)}`];
  for (const one of check.duplicated) {
    for (const copy of one.copies) lines.push(`    ${one.name}: ${copy}`);
  }
  lines.push("  Declare each one in your own package.json, at one range, and reinstall.");
  return lines.join("\n");
}

/** One finding's problem line: what is wrong, where, and why — the action follows it. */
function settingsProblem(finding: SettingsFindingEntry): string {
  const where = finding.environment === null ? "" : ` (${finding.environment})`;
  return `${finding.setting}${where} — ${finding.problem}`;
}

function secretBindingsBlock(check: SecretBindingsCheck): string {
  return ["Secret bindings:", ...describeSecretBindings(check).map((line) => `  ${line}`)].join("\n");
}

/**
 * Every service binding that cannot land — a loop, a target that is no Worker, a kit Worker that is not deployed —
 * one line each, then what rights it. The block is the finding: a project whose bindings all land prints nothing.
 */
function serviceBindingsBlock(check: ServiceBindingsCheck): string {
  const lines = ["Service bindings:"];
  for (const fault of check.faults) {
    lines.push(healthLine(fault.worker, describeServiceBinding(fault)));
    lines.push(`${HEALTH_CONT}${serviceBindingRemedy(fault)}`);
  }
  return lines.join("\n");
}

/**
 * Every Workflow binding into the kit host that reads another database — one line each, then, per environment,
 * the provision that points it at the right one and the redeploy that ships it. The block is the finding.
 */
function hostBindingsBlock(check: HostBindingsCheck, productionEnvironments: readonly string[]): string {
  const lines = ["Kit host bindings:"];
  for (const entry of check.stale) lines.push(healthLine(entry.worker, describeHostBinding(entry)));
  for (const env of [...new Set(check.stale.map((entry) => entry.env))]) {
    const deploy = commandName("deploy");
    lines.push(
      `${HEALTH_INDENT}${provisionRemedy(env, productionEnvironments).say((command) => `Run ${command} — it points each binding at the host that reads its Worker's database — then redeploy with ${deploy} --env ${env}.`)}`,
    );
  }
  return lines.join("\n");
}

/**
 * The stanzas a self-administering project has left unbound — one line each, then the one command that
 * writes them. The block is the finding: a project that declares nothing, or has them all, prints nothing.
 */
function selfBindingBlock(check: SelfBindingCheck, productionEnvironments: readonly string[]): string {
  const lines = ["Self binding:"];
  for (const entry of check.missing) lines.push(healthLine(entry.worker, describeSelfBinding(entry)));
  // One line per environment, with the command `--json` names as its `fix`. A production environment
  // is provisioned with its `--confirm` phrase, which is a person's to give, so its line says so — the same
  // words every provisioning sentence uses, from one builder.
  for (const env of [...new Set(check.missing.map((entry) => entry.env))]) {
    lines.push(
      `${HEALTH_INDENT}${provisionRemedy(env, productionEnvironments).say((command) => `Run ${command} — it writes the binding with the stanza's own script name.`)}`,
    );
  }
  return lines.join("\n");
}

/** Each stanza naming another resource than provision would, and each stale `ownBindings` entry. */
function declaredNamesBlock(check: DeclaredNamesCheck, productionEnvironments: readonly string[]): string {
  const lines = ["Resource names:"];
  for (const mismatch of check.mismatches) {
    lines.push(healthLine(mismatch.worker, describeDeclaredName(mismatch, productionEnvironments)));
  }
  for (const entry of check.unrecognized) lines.push(healthLine(entry.worker, describeUnrecognizedOwnBinding(entry)));
  return lines.join("\n");
}

function workerNamesBlock(check: WorkerNameCheck): string {
  const lines = ["Worker names:"];
  const workers = [...new Set(check.mismatches.map((mismatch) => mismatch.worker))];
  for (const worker of workers) {
    lines.push(`  ${worker}:`);
    for (const mismatch of check.mismatches.filter((entry) => entry.worker === worker)) {
      lines.push(healthLine(mismatch.stamp, describeWorkerName(mismatch)));
      if (mismatch.envs.length > 0) lines.push(`${HEALTH_CONT}env: ${mismatch.envs.join(", ")}`);
    }
  }
  if (workers.length > 0) {
    // No command is offered to fix this one, because none of them can: the directory has already moved, and
    // `pithy worker rename` refuses a destination that exists. The fix is the two edits named above. The
    // command is named anyway, for the next rename — it moves all three at once and this block stays empty.
    lines.push(
      `${HEALTH_INDENT}Make wrangler.jsonc agree with the directory. Next time: ${commandName("worker rename")}.`,
    );
  }
  // The clash, before the convention note, because it is the only half that is a fault: the deploy this
  // stanza describes replaces a capability's own host Worker, and nothing on the account would say so.
  for (const clash of check.reserved) {
    lines.push(`  ${clash.worker}:`);
    lines.push(healthLine(clash.env, describeReservedWorkerName(clash)));
  }
  if (check.reserved.length > 0) {
    lines.push(
      `${HEALTH_INDENT}Rename that stanza, or the Worker. ${commandName("worker rename")} moves all three names.`,
    );
  }
  // And last, the half that is not a fault at all — see {@link WorkerNameConvention}.
  for (const note of check.convention) {
    for (const line of describeWorkerNameConvention(note)) lines.push(`${HEALTH_INDENT}${line}`);
  }
  return lines.join("\n");
}

/**
 * The `Project capabilities` lines — collapsed to one line when everything is current.
 *
 * The unchecked line says *why* it is unchecked. `unknown` means the registry did not answer on an
 * ordinary run and that nobody asked it on an offline one, and blaming a network that was never touched is
 * the sort of wrong a diagnostic is judged on.
 */
function capabilitiesBlock(capabilities: CapabilityStatus[], offline: boolean): string {
  if (capabilities.length === 0 || capabilities.every((cap) => cap.state === "current")) {
    return "Project capabilities: all up to date";
  }
  // Nothing is behind, but nothing was confirmed either — say which, rather than implying currency.
  if (capabilities.every((cap) => cap.state !== "outdated")) {
    return offline
      ? "Project capabilities: version check skipped (offline)"
      : "Project capabilities: version check unavailable (registry unreachable)";
  }
  const width = Math.max(...capabilities.map((cap) => cap.name.length));
  const rows = capabilities.map((cap) => {
    const suffix =
      cap.state === "current" ? " ✓" : cap.state === "unknown" ? " (not checked)" : ` (${outdatedAdvice(cap)})`;
    return `  ${cap.name.padEnd(width)}  ${cap.installed}${suffix}`;
  });
  return ["Project capabilities:", ...rows].join("\n");
}

/**
 * What an outdated row says after the version. Only ever a command that clears the line: `pithy
 * upgrade` alone never moved a package, so naming it was advice that printed the same row again.
 */
function outdatedAdvice(cap: CapabilityStatus): string {
  const available = `${cap.latest} available`;
  if (cap.command === null) {
    switch (cap.reason) {
      case "not-a-registry-range":
        return `${available} — declared as ${cap.declaredAs}. Not moved by ${commandName("upgrade")}.`;
      case "linked":
        return `${available} — linked from a checkout. Not moved by ${commandName("upgrade")}.`;
      case "deprecated":
        return `${available} — deprecated. Not moved by ${commandName("upgrade")}.`;
      case "prerelease":
        return `${available} — a prerelease. Not moved by ${commandName("upgrade")}.`;
      default:
        return `${available} — not a direct dependency`;
    }
  }
  const boundary =
    cap.latest !== null && crossesBreakingBoundary(cap.installed, cap.latest) ? ". Crosses a breaking boundary." : "";
  return `${available} — run \`${cap.command}\`${boundary}`;
}

/** Render the report as the aligned, blocked text of docs/CLI.md §5.6. Verbose vs. terse driven by overall health. */
export function renderDoctorText(report: DoctorReport, home = process.env.HOME ?? ""): string {
  const capsUpToDate = !report.project || report.project.capabilities.every((cap) => cap.state === "current");
  const healthOk = !report.project || report.project.health.ok;
  const cloudflareOk = report.cloudflare.state === "ok";
  // A name that was never asked about is not a name that failed. Someone running `doctor` outside a project
  // is asking about their toolchain, and dragging the whole report verbose to explain a project they do not
  // have would answer a question they did not put. `unconfigured` still forces verbose — there the file is
  // real and a key is missing from it, which is worth the ink.
  const projectNameOk = report.projectName === null || report.projectName.state === "ok";
  // `could-not-check` keeps its silence here rather than forcing verbose: unlike an unreadable name, an
  // unreadable `wrangler.jsonc` is already the health block's line to say, and it says it louder.
  // The convention note is deliberately absent from this conjunction: it is not a finding, so it must not
  // drag a healthy project's whole report verbose. It still prints — see the block below, which is gated
  // on having something to say rather than on `terse`.
  const workerNamesOk =
    !report.workerNames || (report.workerNames.mismatches.length === 0 && report.workerNames.reserved.length === 0);
  // Worth the ink and worth a red CI both, for the reason the workflows rule below is: the symptom is a
  // request that hangs until Cloudflare calls it a 522, so a terse report here would be the toolchain
  // agreeing that nothing is wrong. `could-not-check` keeps its silence, like the block above.
  const selfBindingOk = !report.selfBinding || report.selfBinding.missing.length === 0;
  // Worth the ink, not a red CI: a hand-chosen name may be the one the adopter meant.
  const declaredNamesOk = report.declaredNames?.state !== "drifted";
  const serviceBindingsOk = !report.serviceBindings || report.serviceBindings.faults.length === 0;
  // Worth a red CI: the jobs of a Worker bound to the wrong host never run, and nothing at runtime says so.
  const hostBindingsOk = !report.hostBindings || report.hostBindings.stale.length === 0;
  const featureRatelimitIdsOk = report.featureRatelimitIds?.state !== "reserved";
  // Worth a red CI: the main checkout lints clean, and every worktree's lint fails with an error naming no pattern.
  const biomeIncludesOk = report.biomeIncludes?.state !== "unanchored";
  // Worth a red CI: a scheduled run fails to load icebird, in a Workflow nobody watches.
  const snappyAliasesOk = report.snappyAliases?.state !== "missing";
  // Same silence for `could-not-check` and the same reason: an unreadable config is the `Project:` block's
  // line, and a second block repeating it is how a report starts contradicting itself.
  const environmentsOk = !report.environments || report.environments.drift.length === 0;
  // Worth the ink, not worth a red CI — the rule `secretBindings` below follows, and for the same reason:
  // an environment deploying without a binding its own top level declares is a real fault, and every
  // project scaffolded before the check existed has one. `could-not-check` keeps its silence here, like
  // the block above: an unreadable `wrangler.jsonc` is the health block's line to say, and it says it
  // louder.
  const environmentInheritanceOk =
    !report.environmentInheritance || report.environmentInheritance.unrepeated.length === 0;
  // A blocked sign-in is worth the ink and not a red CI, on the rule above: a project provisioned before the
  // sitekeys were recorded is in this state by construction.
  const turnstileSitekeysOk = report.turnstileSitekeys?.state !== "findings";
  // Worth the ink and worth a red CI, on the same rule as the Workflow block: the whole symptom of an index
  // nothing maintains is that nothing happens. A `could-not-check` keeps the report verbose and leaves the
  // exit alone — an offline run has learned nothing, and a green doctor turned red by a train is a surprise.
  const supportSearchTriggersQuiet =
    report.supportSearchTriggers === null ||
    report.supportSearchTriggers.state === "ok" ||
    report.supportSearchTriggers.state === "not-applicable";
  // A row behind the newest key keeps the report verbose, and so does a read that did not happen; neither fails
  // the exit (see {@link DoctorReport.secretTables}).
  const secretTablesQuiet =
    report.secretTables === null ||
    report.secretTables.state === "ok" ||
    report.secretTables.state === "not-applicable";
  // A failed rotation keeps the report verbose and leaves the exit alone (see {@link DoctorReport.secretRotations}).
  const secretRotationsQuiet =
    report.secretRotations === null ||
    report.secretRotations.state === "ok" ||
    report.secretRotations.state === "not-applicable";
  // Quiet unless somebody is unrestricted or a read did not land — never a failing exit.
  const paymentsAllowancesQuiet =
    report.paymentsAllowances === null ||
    report.paymentsAllowances.state === "not-applicable" ||
    (report.paymentsAllowances.state === "ok" && !namesUnrestricted(report.paymentsAllowances));
  // Quiet when nothing ships or every token is set — never a failing exit.
  const auditSinksQuiet =
    report.auditSinks === null || report.auditSinks.state === "not-applicable" || report.auditSinks.state === "ok";
  // Quiet when nothing is declared, or every block resolves, every count was read and no hold stands. Never a
  // failing exit.
  const retentionQuiet =
    report.retention === null || report.retention.state === "not-applicable" || report.retention.state === "ok";
  // Its own answer, because it is its own question — see {@link DoctorReport.environmentConfigs}. A config
  // that does not load for a declared environment is never terse: it is the loudest finding this report has
  // about a file the adopter owns.
  const environmentConfigsOk = (report.environmentConfigs?.unresolved.length ?? 0) === 0;
  // Both origin faults keep the report verbose, even though only one of them fails the exit. An
  // environment with no origin is the thing `pithy deploy` will refuse, and a report that stayed silent
  // about it would send the adopter to that refusal with no warning. Worth the ink, not worth a red CI.
  const originsOk = !report.origins || report.origins.drift.length === 0;
  // Worth the ink and worth a red CI both, unlike the origins block above: this is the fault whose whole
  // symptom is that nothing happens, so a terse report over it would be the toolchain agreeing that
  // nothing is wrong.
  const workflowsOk = !report.workflows || report.workflows.drift.length === 0;
  const attestationOk = report.attestation?.state !== "findings";
  // A dev login is optional, so having none is a pass — the terse report is for the developer who has
  // nothing to fix, and "you could have a dev login" is not something to fix. Only the two faults speak up.
  const devPreferencesState = report.devPreferences?.state;
  const devPreferencesOk = devPreferencesState !== "unparseable" && devPreferencesState !== "no-user";
  // A misplaced secret keeps the report verbose without failing the exit: it is worth the ink, and it is
  // the state every project that predates the dev secrets file starts in. A *missing* one does not — the
  // four OAuth pairs auth declares are unset in almost every project, and treating that as a fault would
  // drag every report in the world verbose. `devSecretsHealthy` draws that line; the block still prints.
  // A probe that could not run keeps the report verbose, on the same rule `Alias: unknown` follows:
  // "I could not check" is information, and the terse form is the report saying there is nothing to
  // look at. It still never fails the exit.
  const devSecretsCheck = reported(report.devSecrets);
  const devSecretsOk = report.devSecrets === null || (devSecretsCheck !== null && devSecretsHealthy(devSecretsCheck));
  // A deployed Worker that will answer every request with a missing-binding error is worth the ink for
  // the same reason, and it does not fail the exit for the same reason either — see
  // {@link DoctorReport.secretBindings}.
  const secretBindingsOk = !report.secretBindings || report.secretBindings.missing.length === 0;
  // A setting that does not work keeps the report verbose, and a check nobody could run does too — the
  // rule `Alias: unknown` follows. `state` carries both, and it carries the third case the two lists
  // cannot: a whole probe that threw establishes nothing while listing nothing. A *skipped account tier* deliberately does not: that line prints in
  // both forms, like `Secrets:` and `Cloudflare:`, so the terse report can stay terse without ever
  // implying the account was checked.
  const settingsOk = !report.settings || report.settings.state === "ok";
  // A Worker that would start with no bindings at all is worth the ink for exactly the same reason a
  // misplaced secret is, and more so. It does not fail the exit — see {@link DoctorReport.devVars} —
  // but a report must not call this project healthy.
  const devVarsCheck = reported(report.devVars);
  const devVarsOk = report.devVars === null || (devVarsCheck !== null && devVarsHealthy(devVarsCheck));
  // An alias nobody could read keeps the report verbose, on the same rule the `unknown` version state
  // follows: "I could not check" is information, and the terse form is the report saying there is nothing
  // to look at. It still never fails the exit — toolchain state does not.
  const aliasOk = report.alias.state !== "unknown";
  // An unknown keeps the report verbose on purpose: "I could not check" is information worth surfacing.
  const terse =
    report.cli.state === "current" &&
    capsUpToDate &&
    healthOk &&
    cloudflareOk &&
    projectNameOk &&
    workerNamesOk &&
    selfBindingOk &&
    declaredNamesOk &&
    serviceBindingsOk &&
    hostBindingsOk &&
    featureRatelimitIdsOk &&
    biomeIncludesOk &&
    snappyAliasesOk &&
    environmentsOk &&
    environmentInheritanceOk &&
    turnstileSitekeysOk &&
    supportSearchTriggersQuiet &&
    secretTablesQuiet &&
    secretRotationsQuiet &&
    paymentsAllowancesQuiet &&
    auditSinksQuiet &&
    retentionQuiet &&
    environmentConfigsOk &&
    originsOk &&
    workflowsOk &&
    attestationOk &&
    devPreferencesOk &&
    devSecretsOk &&
    secretBindingsOk &&
    settingsOk &&
    devVarsOk &&
    aliasOk &&
    !report.projectLoadError;

  const blocks: string[] = [];

  /**
   * The `Secrets:` line's content — the path, plus whatever {@link describeDevSecretsLocation} has to add.
   *
   * Built once and rendered twice, because it is the one line in the report that belongs in **both**
   * forms. Everything else here reports a fault, and the terse report exists to say nothing when nothing
   * is wrong; this reports a *location*, and "where is the file" is not a complaint. The file is outside
   * every checkout — nothing in the project names it and `ls` will not find it — so a terse
   * report that omitted it would leave the adopter with no way to find it at all. `null` outside a
   * project with a resolvable name, where there is no path to name.
   *
   * **It names the command as well as the path**, on the same rule as `Alias: not installed (run `pithy
   * alias`)`. Knowing where a file is is not the same as having a way to open it: this one is outside the
   * checkout, so no editor's file tree reaches it and no `ls` in the project finds it. The line was the
   * one place an adopter learned the path, and the path was all it gave — leaving "resolve it yourself
   * and open it" as the workflow. `pithy secrets edit` is that step, and this is the only line in
   * the toolchain positioned to mention it.
   */
  const secretsFile = reported(report.devSecretsFile);
  const secretsLocation =
    report.devSecretsFile === null
      ? null
      : secretsFile === null
        ? // Not a path, because none was resolved. Saying nothing would be the report implying there is
          // no file to find, which is the one thing this line exists to prevent.
          "couldn't be checked"
        : (() => {
            const detail = describeDevSecretsLocation(secretsFile);
            const path = tildify(secretsFile.path, home);
            return `${path} (run \`${pithyCommand("secrets edit")}\`)${detail ? ` — ${detail}` : ""}`;
          })();

  /**
   * The `Cloudflare:` line, built once and rendered in **both** forms — the same rule `Secrets:` follows,
   * and for the same reason.
   *
   * It names the credentials file this run resolved, and "which account am I about to deploy to" is not a
   * complaint: it is a location, so it does not belong behind the not-healthy predicate. A machine holding
   * `cloudflare.leed.json` beside `cloudflare.other-co.json` cannot answer it any other way, and the run
   * that most needs the answer — everything green, about to deploy — was the one run that omitted it.
   */
  const cloudflareLine = `Cloudflare: ${describeCloudflareAccess(report.cloudflare, home)}`;

  // CLI version.
  const cliLines = [`${cliAtVersion(report.cli.installed)} (installed via ${report.cli.installer})`];
  if (report.cli.state === "outdated" && report.cli.latest) {
    const boundary = crossesBreakingBoundary(report.cli.installed, report.cli.latest)
      ? ". Crosses a breaking boundary."
      : "";
    cliLines.push(`Update available: ${report.cli.latest}${boundary}`);
    cliLines.push(`Run: ${report.cli.upgradeCommand}`);
  } else if (report.cli.state === "unknown") {
    // Same distinction the capabilities line draws, and it is drawn here first because this is the line
    // everybody reads: skipped is a decision somebody made, unreachable is a network that failed.
    cliLines.push(
      report.offline ? "Version check skipped (offline)." : "Version check unavailable (registry unreachable).",
    );
  } else {
    cliLines.push("Up to date.");
  }
  blocks.push(cliLines.join("\n"));

  // Shell / alias.
  const shellName = report.shell ? report.shell.kind : "unknown";
  const shellLine =
    terse || !report.shell ? `Shell: ${shellName}` : `Shell: ${shellName} (${tildify(report.shell.rcPath, home)})`;
  blocks.push([shellLine, aliasLine(report.alias, terse, home)].join("\n"));

  // Config / State / Notifier — verbose only.
  if (!terse) {
    let notifier: string;
    if (report.notifierEnabled) {
      notifier = "enabled (PITHY_NO_UPDATE_NOTIFIER to disable)";
    } else if (report.notifierDisabledBy === "env") {
      notifier = "disabled (PITHY_NO_UPDATE_NOTIFIER set)";
    } else {
      notifier = `disabled (${pithyCommand("doctor", { flags: { "--enable-notifier": true } })} to re-enable)`;
    }
    // The dev-login line belongs in this block and nowhere else. It is the same question the two lines above
    // it answer — where does the CLI keep this, and what is in it — and it is here because it used not to be
    // resolvable from them: `dev.json` lived under a second, unrelated config root, so this block named a
    // directory that did not contain it. One root, one block.
    const paths = [`Config dir: ${tildify(report.configDir, home)}`, `State file: ${tildify(report.stateFile, home)}`];
    if (report.devPreferences?.state === "could-not-check") {
      // No path, because none was resolved — resolving it is what failed. Naming the config directory
      // here would be a claim about a file this run never located.
      paths.push(`Dev login:  ${describeDevPreferences(report.devPreferences)}`);
    } else if (report.devPreferences) {
      const path = tildify(report.devPreferences.path, home);
      paths.push(`Dev login:  ${path} — ${describeDevPreferences(report.devPreferences)}`);
    }
    // Beside the other two paths rather than in the findings block below, because it answers the same
    // question they do. The terse report has no paths block to sit in, so it gets the line on its own,
    // in this same position — see `secretsLocation` above.
    if (secretsLocation !== null) paths.push(`Secrets:    ${secretsLocation}`);
    // The same block once more, and machine-wide like `State file:` rather than per project like
    // `Dev login:`. A registry that is simply there gets its path and no verdict — the path is the line.
    // The listing under it is the rest of the answer: the path said *where*, and left *why is this
    // project on 8847* to `cat`. Both halves are in the report people already run rather than behind a
    // second command, because the defect being fixed is that this file is invisible, and a command nobody
    // knows exists is not more visible than a line here.
    if (report.portsRegistry) {
      const detail = describePortsRegistry(report.portsRegistry);
      const path = tildify(report.portsRegistry.path, home);
      paths.push(`Ports:      ${path}${detail ? ` — ${detail}` : ""}`);
      for (const row of portsRegistryRows(report.portsRegistry, home)) paths.push(`${PATHS_INDENT}${row}`);
    }
    blocks.push([...paths, `Notifier:   ${notifier}`].join("\n"));
  } else if (secretsLocation !== null) {
    // Unpadded, because there is nothing here to align it against: the terse report carries this line
    // and no other path. Same position in the report either way, so the two forms read as one document.
    blocks.push(`Secrets: ${secretsLocation}`);
  }

  // Project. Three states across two fields, and all three are said out loud: the config loaded, it is
  // present but would not load, or there is none here. Stated here, once, by the block whose subject it
  // is, rather than left to the `Project name:` line.
  if (report.projectLoadError) {
    blocks.push(["Project: pithy.config.ts found", `  could not load — ${report.projectLoadError}`].join("\n"));
  } else if (report.project) {
    blocks.push(
      ["Project: pithy.config.ts found", capabilitiesBlock(report.project.capabilities, report.offline)].join("\n"),
    );
    // Or when the project carries a finding that is deliberately green: a declined binding, a generated
    // value the kit has since changed its mind about, a project-global resource its Workers do not share,
    // a capability two Workers hold at two versions. The block is the only place any of them is reported,
    // and a project whose every check passes is exactly the project they are about — gating the block on
    // `ok` alone would print their output on every report except the ones they are for.
    if (!report.project.health.ok || projectHasGreenFindings(report.project.health)) {
      blocks.push(
        healthBlock(
          report.project.health,
          report.productionEnvironments,
          report.checkoutSetUp !== false,
          report.project.dir,
        ),
      );
    }
  } else {
    blocks.push(`Project: no pithy.config.ts here — run \`${pithyCommand("init")}\`, or change to a project directory`);
  }

  // Cloudflare credentials, on every run. See `cloudflareLine` above for why this one is not gated on
  // the report having something to complain about.
  blocks.push(cloudflareLine);

  // The project name, reconciled against what is provisioned. Its own block rather than a second
  // Cloudflare line: the credentials answer "can I reach the account", this answers "is what I would
  // find there still mine". Absent when the config could not be read — the `Project:` line above has
  // already said so, and this line has no name to reconcile.
  if (!terse && report.projectName) blocks.push(`Project name: ${describeProjectName(report.projectName)}`);

  // The Workers' own names, and only when they disagree. A Worker whose three stamps agree has nothing to
  // report — the block is the finding, the way `Project health` is.
  if (
    report.workerNames &&
    report.workerNames.mismatches.length + report.workerNames.reserved.length + report.workerNames.convention.length > 0
  ) {
    blocks.push(workerNamesBlock(report.workerNames));
  }

  // Straight after the names, because it is the same stanza asked what it binds rather than what it is
  // called. The block is the finding — see {@link selfBindingBlock}.
  if (report.selfBinding && report.selfBinding.missing.length > 0) {
    blocks.push(selfBindingBlock(report.selfBinding, report.productionEnvironments));
  }

  // What a stanza names its resources, against what provision would. The block is the finding.
  if (report.declaredNames && report.declaredNames.state === "drifted") {
    blocks.push(declaredNamesBlock(report.declaredNames, report.productionEnvironments));
  }

  // The other half of what a stanza binds: another Worker of the project. The block is the finding.
  if (report.serviceBindings && report.serviceBindings.faults.length > 0) {
    blocks.push(serviceBindingsBlock(report.serviceBindings));
  }

  // The Workflow half of what a stanza binds into another Worker: a kit host. The block is the finding.
  if (report.hostBindings && report.hostBindings.stale.length > 0) {
    blocks.push(hostBindingsBlock(report.hostBindings, report.productionEnvironments));
  }

  // A rate-limit namespace in the feature range. The block is the finding.
  if (report.featureRatelimitIds?.state === "reserved") {
    blocks.push(
      [
        "Rate limiters:",
        ...report.featureRatelimitIds.findings.map((finding) => `${HEALTH_INDENT}${finding}`),
        `${HEALTH_INDENT}${FEATURE_RATELIMIT_IDS_ACTION}`,
      ].join("\n"),
    );
  }

  // A Biome exclusion that takes every file of a checkout with it. The block is the finding.
  if (report.biomeIncludes?.state === "unanchored") {
    blocks.push(
      [
        "Biome:",
        ...report.biomeIncludes.findings.map((finding) => `${HEALTH_INDENT}${finding}`),
        `${HEALTH_INDENT}${BIOME_INCLUDES_ACTION}`,
      ].join("\n"),
    );
  }

  // A Worker whose lakehouse schedules and whose wrangler.jsonc does not alias hysnappy.
  if (report.snappyAliases?.state === "missing") {
    blocks.push(
      [
        "Scheduled lakehouse runs:",
        ...report.snappyAliases.missing.map((entry) => `${HEALTH_INDENT}${describeMissingSnappyAlias(entry)}`),
        `${HEALTH_INDENT}${SNAPPY_ALIAS_ACTION}`,
      ].join("\n"),
    );
  }

  // The AI clients that could read the docs and cannot. The block is the finding, and it prints
  // in both forms: it is short, it is actionable, and it is never in the way of anything.
  if (report.docsMcp?.state === "unconnected") {
    blocks.push(
      [
        "AI clients:",
        ...report.docsMcp.findings.map((finding) => `${HEALTH_INDENT}${finding}`),
        `${HEALTH_INDENT}${DOCS_MCP_ACTION}`,
      ].join("\n"),
    );
  }

  // A composed capability's test bindings missing from the Workers test config. Printed in both forms.
  if (report.testBindings?.state === "missing") {
    blocks.push(
      [
        "Workers tests:",
        ...describeTestBindings(report.testBindings).map((finding) => `${HEALTH_INDENT}${finding}`),
        `${HEALTH_INDENT}${TEST_BINDINGS_ACTION}`,
      ].join("\n"),
    );
  }

  // A package the Workers test config imports that the project root does not resolve. Printed in both forms.
  if (report.rootImports?.state === "unresolved") {
    blocks.push(
      [
        "Root imports:",
        ...describeRootImports(report.rootImports).map((finding) => `${HEALTH_INDENT}${finding}`),
        `${HEALTH_INDENT}${ROOT_IMPORTS_ACTION}`,
      ].join("\n"),
    );
  }

  // An Expo app whose React is not its renderer's. Printed in both forms.
  if (report.expoReact?.state === "mismatched") {
    blocks.push(
      [
        "Expo apps:",
        ...describeExpoReact(report.expoReact).map((finding) => `${HEALTH_INDENT}${finding}`),
        `${HEALTH_INDENT}${EXPO_REACT_ACTION}`,
      ].join("\n"),
    );
  }

  // A composed lakehouse whose DuckDB is not installed. Printed in both forms.
  if (report.localLakehouse?.state === "missing") {
    blocks.push(
      [
        "Local lakehouse:",
        ...describeLocalLakehouse(report.localLakehouse).map((finding) => `${HEALTH_INDENT}${finding}`),
        `${HEALTH_INDENT}${LOCAL_LAKEHOUSE_ACTION}`,
      ].join("\n"),
    );
  }

  // A composed lakehouse table that keeps every snapshot. Printed in both forms.
  if (report.keptSnapshots?.state === "keeps") {
    blocks.push(
      [
        "Lakehouse snapshots:",
        ...describeKeptSnapshots(report.keptSnapshots).map((finding) => `${HEALTH_INDENT}${finding}`),
        `${HEALTH_INDENT}${KEPT_SNAPSHOTS_ACTION}`,
      ].join("\n"),
    );
  }

  // A capability the root declares beside a Worker. Printed in both forms.
  if (report.duplicateCapabilities?.state === "duplicated") {
    blocks.push(
      [
        "Capabilities declared twice:",
        ...describeDuplicateCapabilities(report.duplicateCapabilities).map((finding) => `${HEALTH_INDENT}${finding}`),
        `${HEALTH_INDENT}${DUPLICATE_CAPABILITIES_ACTION}`,
      ].join("\n"),
    );
  }

  // A var a stanza drops, or holds a value its declaration refuses. Printed in both forms.
  if (report.varStanzas?.state === "faulty") {
    blocks.push(
      [
        "Worker vars:",
        ...describeVarStanzas(report.varStanzas).map((finding) => `${HEALTH_INDENT}${finding}`),
        `${HEALTH_INDENT}${VAR_STANZAS_ACTION}`,
      ].join("\n"),
    );
  }

  // The environment declaration, and only when a Worker disagrees with it. The block is the finding.
  if (report.environments && report.environments.drift.length > 0) {
    blocks.push(environmentsBlock(report.environments));
  }

  // Straight after it, because it is the same file asked what is inside a stanza rather than which ones
  // exist. A project passes the block above and fails this one whenever a top-level key an environment
  // does not inherit was never repeated. The block is the finding.
  if (report.environmentInheritance && report.environmentInheritance.unrepeated.length > 0) {
    blocks.push(environmentInheritanceBlock(report.environmentInheritance));
  }

  if (report.turnstileSitekeys?.state === "findings") {
    blocks.push(turnstileSitekeysBlock(report.turnstileSitekeys));
  }

  // Straight after it, because it is the same shape of fault one capability over: a project that is
  // provisioned and still cannot do the thing it was provisioned for, with nothing failing to say so.
  if (report.supportSearchTriggers && !supportSearchTriggersQuiet) {
    blocks.push(supportSearchTriggersBlock(report.supportSearchTriggers));
  }

  // Both forms, whenever a table is declared — see {@link secretTablesBlock}.
  if (report.secretTables && report.secretTables.state !== "not-applicable") {
    blocks.push(secretTablesBlock(report.secretTables));
  }

  // Beside it, because it is the same vault asked a second question: not whether the master key reached every
  // row, but whether a secret's own unattended rotation failed.
  // Only when there is something to say: a failure, or an environment it could not read. A healthy ledger is
  // the ordinary state of every deployed project, and a block saying so on every run is a block nobody reads.
  if (report.secretRotations && !secretRotationsQuiet) {
    blocks.push(secretRotationsBlock(report.secretRotations));
  }

  // Every meter and every unrestricted subject, whenever payments is composed and the report is verbose.
  if (report.paymentsAllowances && report.paymentsAllowances.state !== "not-applicable") {
    blocks.push(paymentsAllowancesBlock(report.paymentsAllowances));
  }

  // Every sink, whenever one is declared and the report is verbose, and whenever a token is missing.
  if (report.auditSinks && report.auditSinks.state !== "not-applicable") {
    blocks.push(auditSinksBlock(report.auditSinks));
  }

  // Every Worker's retention, whenever one declares a block or composes the control plane, and every standing hold.
  if (report.retention && report.retention.state !== "not-applicable") {
    blocks.push(retentionBlock(report.retention));
  }

  // Straight after it, because it is the same declaration asked whether it *works*: one of these
  // environments has a `pithy.config.ts` that throws when it is composed. The reader meets it here, near
  // the top, as a config that does not load — never as a footnote under the secret lists it also narrows.
  if (report.environmentConfigs && report.environmentConfigs.unresolved.length > 0) {
    blocks.push(environmentConfigsBlock(report.environmentConfigs));
  }

  // Where each declared environment answers, and only when one of them serves an origin nothing named.
  // Beside the environments block because it is the same argument one level down: an environment is
  // declared, and now what is true about it must be too.
  if (report.origins && report.origins.drift.length > 0) blocks.push(originsBlock(report.origins));

  // And what each declared environment runs, when its stanza does not bind what the app declares. Beside
  // the origins block for the same reason that one sits beside the environments block: the same argument
  // about the same environment, one declaration further in.
  if (report.workflows && report.workflows.drift.length > 0) blocks.push(workflowsBlock(report.workflows));
  if (report.attestation?.state === "findings") blocks.push(attestationBlock(report.attestation));
  if (report.guestSignIn?.state === "findings") blocks.push(guestSignInBlock(report.guestSignIn));

  // And what an adopter plugged into a capability. Beside the blocks above because it is the same
  // subject — what this project actually composes — and unlike them it prints when there is nothing
  // wrong, because there is nothing here that can be wrong. Terse runs skip it: it is not a fault, and
  // `--terse` is the form that reports only faults.
  if (!terse && report.extensions && report.extensions.extensions.length > 0) {
    blocks.push(extensionsBlock(report.extensions));
  }

  // Dev secrets, and only when something is wrong with them. The block is the finding: a project whose
  // secrets are in the file they belong in needs no line saying so, and every project that predates
  // the dev secrets file needs one every run until it moves them. Nothing here fails the exit — see
  // {@link DoctorReport.devSecrets}.
  if (report.devSecrets || report.devVars || report.devVarsLocal) {
    // A probe that could not run says so rather than contributing nothing. Silence here is the
    // same sentence a clean file produces, and this block is read by somebody whose dev environment is
    // already not working.
    const unchecked = (label: string, value: Checked<unknown> | null): string[] =>
      value?.state === "could-not-check" ? [`${label} couldn't be checked.`] : [];
    const devVars = reported(report.devVars);
    const devSecrets = reported(report.devSecrets);
    const devVarsLocal = reported(report.devVarsLocal);
    const lines = [
      // First in the block, because it is the loudest thing there is to say about a dev environment:
      // that Worker answers every request with a missing-binding error, and the lines below it are
      // usually why. Everything else here is a value in the wrong file; this one is a Worker with none.
      ...(devVars ? describeDevVars(devVars) : unchecked(".dev.vars:", report.devVars)),
      ...(devSecrets
        ? describeDevSecrets(devSecrets, { setUp: report.checkoutSetUp !== false })
        : unchecked("secrets.jsonc:", report.devSecrets)),
      // In the same block, because it is the same question asked of the file beside it: what is in a
      // git-ignored file that nothing else in the project knows about.
      ...(devVarsLocal ? describeDevVarsLocal(devVarsLocal) : unchecked(".dev.vars.local:", report.devVarsLocal)),
    ];
    if (lines.length > 0) blocks.push(["Dev secrets:", ...lines.map((line) => `  ${line}`)].join("\n"));
  }

  // The same registry asked about the deployed environments. After `Dev secrets:` because a developer
  // reads this report about the project in front of them first, and a deploy second.
  if (report.secretBindings && report.secretBindings.missing.length > 0) {
    blocks.push(secretBindingsBlock(report.secretBindings));
  }

  // And whether the values in all of that actually work. Last of the project blocks because it is the
  // only one that reaches past the checkout — it asks the account the block above it only asks a file
  // about — and it prints in both forms of the report, for the reason {@link settingsBlock} states.
  if (report.settings) blocks.push(settingsBlock(report.settings));

  // And whether anything this project sends would leave this machine at all — the question `Settings:`
  // does not ask, because it is about the machine rather than about a value.
  if (report.localDelivery) blocks.push(localDeliveryBlock(report.localDelivery));
  if (report.sharedRuntimes && report.sharedRuntimes.duplicated.length > 0) {
    blocks.push(sharedRuntimesBlock(report.sharedRuntimes));
  }

  // OS / runtime. Named explicitly, because under Bun `report.node` is an emulated compatibility level
  // rather than the interpreter — reporting it alone would name a runtime that is not running.
  const runtime =
    report.runtime.nodeCompat === null
      ? `${report.runtime.name} ${report.runtime.version}`
      : `${report.runtime.name} ${report.runtime.version} (Node ${report.runtime.nodeCompat} compat)`;
  blocks.push([`OS:      ${report.os.name} ${report.os.version}`, `Runtime: ${runtime}`].join("\n"));

  return `\n${blocks.join("\n\n")}`;
}

/** The `--json` mirror of every block (agents can't read aligned columns). Health failures still drive the exit. */
/** The `devVars` block: the check, its sentences, and seeding as the `fix` beside each empty Worker. */
function jsonDevVars(check: DevVarsCheck): Record<string, unknown> {
  return {
    ...check,
    empty: check.empty.map((entry) => ({ ...entry, fix: EMPTY_DEV_VARS_FIX })),
    detail: describeDevVars(check),
  };
}

export function renderDoctorJson(report: DoctorReport): Record<string, unknown> {
  return {
    cli: report.cli,
    shell: report.shell?.kind ?? null,
    // An object rather than a string, because the answer is tri-state and a third string would leave a
    // script no way to reach the file the third state is about. `state` is `installed`, `not-installed`, or
    // `unknown`; `rcPath` is the file, absolute here like every other
    // path in this payload; `reason` is the refusal's own sentence, and `null` on the two known states.
    alias: report.alias,
    configDir: report.configDir,
    stateFile: report.stateFile,
    notifier: report.notifierEnabled ? "enabled" : "disabled",
    // Whether this run refused ambient credentials and the network. Unconditional like every key
    // here, and a boolean rather than an absence, because the question a script asks of this payload is
    // "was that check actually run" — and `false` is as much of an answer as `true`.
    offline: report.offline,
    project: report.projectLoadError
      ? { present: true, loadError: report.projectLoadError }
      : report.project
        ? {
            present: true,
            capabilities: report.project.capabilities,
            // Each finding with its `fix` beside it: the health is the domain type `upgrade` reuses,
            // so the field is added on the way out rather than to the type.
            health: healthWithFixes(
              report.project.health,
              report.productionEnvironments,
              report.checkoutSetUp !== false,
              report.project.dir,
            ),
          }
        : null,
    cloudflare: {
      state: report.cloudflare.state,
      missing: report.cloudflare.missing,
      tokenStatus: report.cloudflare.tokenStatus,
      credentialSplit: report.cloudflare.credentialSplit,
      // The resolved file, absolute here rather than tilde-abbreviated, on the same rule as every other
      // path in this payload: `--json` is read by agents and scripts, which need a path they can open.
      configPath: report.cloudflare.configPath ?? null,
      accountName: report.cloudflare.accountName ?? null,
      accountMismatch: report.cloudflare.accountMismatch ?? null,
      // Beside `configPath` because the two are only useful together: the path is the file this run
      // resolved, and this is whether the credentials actually came out of it.
      credentialSource: report.cloudflare.credentialSource ?? null,
      // Which profile is bound here and who signed in to it, and which kind of credential is in force.
      session: report.cloudflare.session ?? null,
      credentialKind: report.cloudflare.credentialKind ?? null,
      // Where the store id and R2 credentials came from: `configPath`, the environment, or nowhere.
      accountKeySources: report.cloudflare.accountKeySources ?? null,
      detail: describeCloudflareAccess(report.cloudflare),
    },
    // `null` alongside a `null` project: one fact, one shape, both keys agreeing that there is no project
    // here to name. An agent reading this never sees a name verdict for a directory that has no config.
    projectName: report.projectName
      ? {
          state: report.projectName.state,
          project: report.projectName.project,
          // A rename orphans everything provisioned, so it is the adopter's call: an edit, never a command.
          misnamed: report.projectName.misnamed.map((entry) => ({ ...entry, fix: null })),
          featureMarker: report.projectName.featureMarker ?? null,
          detail: describeProjectName(report.projectName),
        }
      : null,
    // Same `null` discipline: no project, no Workers, no verdict. Each mismatch carries its own sentence
    // so an agent fixing it never has to reproduce the wording from the fields.
    workerNames: report.workerNames
      ? {
          state: report.workerNames.state,
          // A rename that already happened on disk: an edit, so no command (`doctor/failures.ts`).
          mismatches: report.workerNames.mismatches.map((mismatch) => ({
            ...mismatch,
            detail: describeWorkerName(mismatch),
            fix: null,
          })),
          // Its own key, not a mismatch: a clash is established against the host registry rather than
          // against the directory, and its remedy is a different one. It is part of `drifted`, so a
          // consumer reading `state` alone still sees the fault.
          reserved: report.workerNames.reserved.map((clash) => ({
            ...clash,
            detail: describeReservedWorkerName(clash),
            fix: null,
          })),
          // And its own key for the opposite reason: this one never reaches `state`, so a consumer that
          // only reads `state` must not see it, and a consumer that wants it must be able to ask.
          convention: report.workerNames.convention.map((note) => ({
            ...note,
            detail: describeWorkerNameConvention(note).join(" "),
          })),
        }
      : null,
    // Same `null` discipline, and each unbound stanza carries its own sentence: `declared` is what tells a
    // consumer that an empty `missing` is a project with the binding rather than one that never asked.
    featureRatelimitIds: report.featureRatelimitIds
      ? { state: report.featureRatelimitIds.state, findings: report.featureRatelimitIds.findings }
      : null,
    biomeIncludes: report.biomeIncludes
      ? { state: report.biomeIncludes.state, findings: report.biomeIncludes.findings }
      : null,
    snappyAliases: report.snappyAliases
      ? {
          state: report.snappyAliases.state,
          missing: report.snappyAliases.missing.map((entry) => entry.worker),
          findings: report.snappyAliases.missing.map(describeMissingSnappyAlias),
        }
      : null,
    docsMcp: report.docsMcp
      ? {
          state: report.docsMcp.state,
          findings: report.docsMcp.findings,
          // The same clients as data, each with the command that connects it, so an agent never
          // takes the id out of a sentence.
          clients: report.docsMcp.clients.map((client) => ({ ...client, fix: docsConnectFix(client.client) })),
          detail: describeDocsMcp(report.docsMcp),
        }
      : null,
    testBindings: report.testBindings
      ? {
          state: report.testBindings.state,
          missing: report.testBindings.missing.map((entry) => ({
            ...entry,
            detail: describeTestBindings({ state: "missing", missing: [entry] }).join(" "),
          })),
          findings: describeTestBindings(report.testBindings),
        }
      : null,
    rootImports: report.rootImports
      ? {
          state: report.rootImports.state,
          unresolved: report.rootImports.unresolved.map((entry) => ({
            ...entry,
            detail: describeRootImports({ state: "unresolved", unresolved: [entry] }).join(" "),
            // An edit to the root package.json and an install, which no `pithy` command makes.
            fix: null,
          })),
          findings: describeRootImports(report.rootImports),
        }
      : null,
    expoReact: report.expoReact
      ? {
          state: report.expoReact.state,
          mismatched: report.expoReact.mismatched.map((entry) => ({
            ...entry,
            detail: describeExpoReact({ state: "mismatched", mismatched: [entry] }).join(" "),
            // `command` is Expo's install, which no `pithy` command runs.
            fix: null,
          })),
          findings: describeExpoReact(report.expoReact),
        }
      : null,
    localLakehouse: report.localLakehouse
      ? { ...report.localLakehouse, findings: describeLocalLakehouse(report.localLakehouse) }
      : null,
    keptSnapshots: report.keptSnapshots
      ? { ...report.keptSnapshots, findings: describeKeptSnapshots(report.keptSnapshots) }
      : null,
    duplicateCapabilities: report.duplicateCapabilities
      ? {
          state: report.duplicateCapabilities.state,
          duplicates: report.duplicateCapabilities.duplicates.map((entry) => ({
            ...entry,
            detail: describeDuplicateCapabilities({ state: "duplicated", duplicates: [entry] }).join(" "),
            // An edit to the root package.json, which no `pithy` command makes.
            fix: null,
          })),
          findings: describeDuplicateCapabilities(report.duplicateCapabilities),
        }
      : null,
    varStanzas: report.varStanzas
      ? {
          state: report.varStanzas.state,
          vars: report.varStanzas.findings.map((entry) => ({
            ...entry,
            detail: describeVarStanzas({ state: "faulty", findings: [entry] }).join(" "),
            fix: varStanzaFix(entry),
          })),
          findings: describeVarStanzas(report.varStanzas),
        }
      : null,
    selfBinding: report.selfBinding
      ? {
          state: report.selfBinding.state,
          declared: report.selfBinding.declared,
          missing: report.selfBinding.missing.map((entry) => ({
            ...entry,
            detail: describeSelfBinding(entry),
            fix: provisionFixCommand(entry.env, report.productionEnvironments),
          })),
        }
      : null,
    declaredNames: report.declaredNames
      ? {
          state: report.declaredNames.state,
          mismatches: report.declaredNames.mismatches.map((mismatch) => ({
            ...mismatch,
            detail: describeDeclaredName(mismatch, report.productionEnvironments),
            fix: null,
          })),
          unrecognized: report.declaredNames.unrecognized.map((entry) => ({
            ...entry,
            detail: describeUnrecognizedOwnBinding(entry),
            fix: null,
          })),
        }
      : null,
    serviceBindings: report.serviceBindings
      ? {
          state: report.serviceBindings.state,
          faults: report.serviceBindings.faults.map((fault) => ({
            ...fault,
            detail: serviceBindingDetail(fault),
            fix: serviceBindingFix(fault),
          })),
        }
      : null,
    hostBindings: report.hostBindings
      ? {
          state: report.hostBindings.state,
          stale: report.hostBindings.stale.map((entry) => ({
            ...entry,
            detail: `${entry.worker} ${describeHostBinding(entry)}`,
            fix: provisionFixCommand(entry.env, report.productionEnvironments),
          })),
        }
      : null,
    // Same `null` discipline once more, and each drift carries its own sentence — the remedy for an
    // orphan is not the remedy for a disagreement, and a consumer must not have to work out which.
    environments: report.environments
      ? {
          state: report.environments.state,
          declared: report.environments.declared,
          // No command renames a stanza or a declaration, so no drift has a `fix`.
          drift: report.environments.drift.map((drift) => ({
            ...drift,
            detail: describeEnvironmentDrift(drift, report.environments?.declared ?? []),
            fix: null,
          })),
        }
      : null,
    // The same stanzas asked what is inside them. Its own key rather than a field on the one
    // above, and each finding carries its own sentence — the cost of a missing `version_metadata` is not
    // the cost of a missing `vars`, and a script must not have to reconstruct which from a key name.
    // Its own key: the lines are the report's sentences, and the two lists are what a script acts on.
    turnstileSitekeys: report.turnstileSitekeys
      ? {
          ...report.turnstileSitekeys,
          unrendered: report.turnstileSitekeys.unrendered.map((found) => ({
            ...found,
            fix: unrenderedTurnstileFix(found),
          })),
          stranded: report.turnstileSitekeys.stranded.map((found) => ({ ...found, fix: strandedTurnstileFix(found) })),
          detail: describeTurnstileSitekeys(report.turnstileSitekeys),
        }
      : null,
    // Per environment, because that is the grain the fix has: a project whose staging was re-provisioned and
    // whose production was not is two different answers, and a single verdict would hide the one that matters.
    supportSearchTriggers: report.supportSearchTriggers
      ? {
          ...report.supportSearchTriggers,
          environments: report.supportSearchTriggers.environments.map((answer) => ({
            ...answer,
            fix: supportSearchFix(answer),
          })),
          detail: describeSupportSearchTriggers(report.supportSearchTriggers),
        }
      : null,
    // Per environment, with the command a table that is declared and not migrated there needs.
    secretTables: report.secretTables
      ? {
          ...report.secretTables,
          environments: report.secretTables.environments.map((answer) => ({ ...answer, fix: secretTablesFix(answer) })),
          detail: describeSecretTables(report.secretTables),
        }
      : null,
    // Per environment, with `fix` — always null, and `secretRotationsFix` says why.
    secretRotations: report.secretRotations
      ? {
          ...report.secretRotations,
          environments: report.secretRotations.environments.map((answer) => ({
            ...answer,
            fix: secretRotationsFix(answer),
          })),
          detail: describeSecretRotations(report.secretRotations),
        }
      : null,
    // No command fixes either list: a meter is a config decision and an unrestricted subject is a grant
    // somebody made on purpose. Each item still carries `fix`, as null, so a client reads every list one way.
    paymentsAllowances: report.paymentsAllowances
      ? {
          state: report.paymentsAllowances.state,
          meters: report.paymentsAllowances.meters.map((line) => ({ ...line, fix: null })),
          environments: report.paymentsAllowances.environments.map((answer) => ({ ...answer, fix: null })),
          detail: describePaymentsAllowances(report.paymentsAllowances),
        }
      : null,
    // A sink is a config decision, so it carries no `fix`. An unset token's `fix` is the create that sets it.
    auditSinks: report.auditSinks
      ? {
          state: report.auditSinks.state,
          sinks: report.auditSinks.sinks.map((line) => ({ ...line, fix: null })),
          secrets: report.auditSinks.secrets.map((answer) => ({
            ...answer,
            fix:
              answer.state === "unset"
                ? String(pithyCommand("secrets create", { args: [answer.secret], flags: { "--env": answer.env } }))
                : null,
          })),
          detail: describeAuditSinks(report.auditSinks),
        }
      : null,
    environmentInheritance: report.environmentInheritance
      ? {
          state: report.environmentInheritance.state,
          // A key to repeat in a stanza is an edit, so no command.
          unrepeated: report.environmentInheritance.unrepeated.map((found) => ({
            ...found,
            detail: describeUnrepeatedKey(found),
            fix: null,
          })),
        }
      : null,
    // The same declaration asked whether it loads at all. Its own key rather than a field on the
    // one above, because an environment whose config throws and one whose stanzas drift are two different
    // faults with two different fixes — and this one gates the exit, so a script must be able to reach it
    // without parsing a sentence.
    environmentConfigs: report.environmentConfigs
      ? {
          // The config's own refusal is the remedy, and it is an edit to that config.
          unresolved: report.environmentConfigs.unresolved.map((entry) => ({ ...entry, fix: null })),
          detail: describeEnvironmentConfigs(report.environmentConfigs),
        }
      : null,
    // Same `null` discipline once more, and each drift carries its own sentence: the remedy for "no
    // origin at all" is not the remedy for "workers.dev is open beside your domain", and a consumer must
    // not have to work out which from a fault name.
    origins: report.origins
      ? {
          state: report.origins.state,
          drift: report.origins.drift.map((drift) => ({
            ...drift,
            detail: describeOriginDrift(drift),
            fix: originDriftFix(drift),
          })),
        }
      : null,
    // Same `null` discipline, and each drift carries both sides of the comparison as well as its own
    // sentence: a consumer fixing this needs to know what the stanza binds *and* what the declaration
    // says, and reconstructing either from a fault name is not something a payload should ask for.
    workflows: report.workflows
      ? {
          state: report.workflows.state,
          drift: report.workflows.drift.map((drift) => ({
            ...drift,
            detail: describeWorkflowDrift(drift),
            fix: workflowDriftFix(drift),
          })),
        }
      : null,
    attestation: report.attestation
      ? {
          state: report.attestation.state,
          findings: report.attestation.findings.map((finding) => ({
            ...finding,
            detail: describeTestAttestation(finding),
            fix: null,
          })),
        }
      : null,
    guestSignIn: report.guestSignIn
      ? {
          state: report.guestSignIn.state,
          findings: report.guestSignIn.findings.map((finding) => ({
            ...finding,
            detail: describeGuestSignIn(finding),
            fix: null,
          })),
        }
      : null,
    // Same `null` discipline, and each entry carries its own sentence so an agent never has to
    // reproduce the wording from the fields. Never a fault, so nothing here is a `state`.
    extensions: report.extensions
      ? {
          extensions: report.extensions.extensions.map((entry) => ({ ...entry, detail: describeExtension(entry) })),
        }
      : null,
    // The path is absolute here, not tilde-abbreviated: `--json` is read by agents and scripts, which need
    // a path they can open, not one a human recognizes. The same `null` discipline as the two above.
    devPreferences: report.devPreferences
      ? { ...report.devPreferences, detail: describeDevPreferences(report.devPreferences) }
      : null,
    // Same `null` discipline. `detail` is nullable here rather than always a sentence: a registry that is
    // present with nothing stray beside it has no verdict to give, and inventing one ("ok") would put a
    // string in front of agents that means nothing they can act on.
    portsRegistry: report.portsRegistry
      ? { ...report.portsRegistry, detail: describePortsRegistry(report.portsRegistry) }
      : null,
    // Same `null` discipline, and each finding carries its own sentence so an agent fixing it never has to
    // reproduce the wording from the fields. `mode` is octal-formatted here for the same reason: `420` is
    // not a permission anybody recognizes.
    devSecretsFile: report.devSecretsFile === null ? null : { ...report.devSecretsFile },
    devSecrets: jsonDevSecrets(report.devSecrets, report.checkoutSetUp !== false),
    // Same `null` discipline once more, and each finding carries its own sentence: one command writes
    // every one of them, and an agent must not have to reconstruct which from a binding name.
    secretBindings: report.secretBindings
      ? {
          state: report.secretBindings.state,
          missing: report.secretBindings.missing.map((entry) => ({ ...entry, fix: secretBindingFix(entry) })),
          detail: describeSecretBindings(report.secretBindings),
        }
      : null,
    // Every finding carries its own sentence, and **every skip is a key rather than an absence**: a
    // script asking "do this project's settings work" has to be able to tell a clean pass from a check
    // that never ran, and only `account.state` and `unchecked` say which.
    settings: report.settings
      ? {
          state: report.settings.state,
          account: report.settings.account,
          checked: report.settings.checked,
          // `fix` is the capability's own where its check named one, and `null` otherwise — never absent, so a
          // capability older than the field reads the same as one that named no command.
          findings: report.settings.findings.map((finding) => ({
            ...finding,
            detail: describeSettingsFinding(finding),
            fix: finding.fix ?? null,
          })),
          unchecked: report.settings.unchecked,
          detail: describeSettingsAccount(report.settings.account),
        }
      : null,
    // Not a verdict a script gates on — the simulator is a choice — so `live` is the field and the
    // `detail` is the run's own sentence about why.
    sharedRuntimes: report.sharedRuntimes
      ? {
          duplicated: report.sharedRuntimes.duplicated.map((one) => one.name),
          copies: Object.fromEntries(report.sharedRuntimes.resolutions.map((one) => [one.name, one.copies])),
          detail: describeSharedRuntimes(report.sharedRuntimes),
        }
      : null,
    localDelivery: report.localDelivery
      ? {
          live: report.localDelivery.live,
          capability: report.localDelivery.capability,
          detail: describeLocalDelivery(report.localDelivery),
          hosts: report.localDelivery.hosts.map((host) => ({
            host: host.name,
            live: host.live,
            detail: describeLocalDelivery(host),
          })),
        }
      : null,
    devVarsLocal: reported(report.devVarsLocal)
      ? { ...report.devVarsLocal, detail: describeDevVarsLocal(report.devVarsLocal as DevVarsLocalCheck) }
      : report.devVarsLocal,
    // Names only, never a value — the same discipline as its neighbor. The whole `root` classification
    // is carried rather than only the findings, because an agent asking "what is in that file and what
    // reads it" is asking the question the classification *is*, and a filtered list answers half of it.
    devVars: reported(report.devVars) ? jsonDevVars(report.devVars as DevVarsCheck) : report.devVars,
    os: `${report.os.name} ${report.os.version}`,
    runtime: report.runtime,
    node: report.node,
    // Every check that fails the exit, each with the command that rights it. The exit is this list's
    // emptiness, so a script reads one or the other and gets the same answer.
    failures: doctorFailures(report),
  };
}

/**
 * One check's block in the payload: the keys `docs/commands/doctor.md` names for it, typed, and open beyond
 * them. Its findings are open objects, each carrying its own `detail` sentence beside the fields the
 * check found — the per-finding shapes are the check modules' own, and the page is where they are read.
 */
const Findings = (what: string) =>
  z
    .array(z.looseObject({}).describe(`One ${what}, with its fields and its own \`detail\`.`))
    .describe(`Every ${what}.`);
/**
 * {@link Findings} for a block whose findings are faults: each carries `fix` beside its `detail`, the
 * command that rights it or `null`.
 */
const Fixed = (what: string) =>
  z
    .array(z.looseObject({ fix: DoctorFix }).describe(`One ${what}, with its fields, its \`detail\` and its \`fix\`.`))
    .describe(`Every ${what}.`);
const Lines = z.array(z.string().describe("One line of the report.")).describe("The report's lines for this check.");
const State = (states: string) => z.string().describe(`The verdict — ${states}.`);
const Check = (description: string, shape: z.ZodRawShape) => z.looseObject(shape).nullable().describe(description);

/** One finding of `project.health`, declared whole, with its `fix` (`healthWithFixes`). */
const HealthFinding = (what: string, shape: z.ZodRawShape) =>
  z.array(z.object({ ...shape, fix: DoctorFix }).describe(`One ${what}, with its \`fix\`.`)).describe(`Every ${what}.`);

/** `ok` beside a check's lists: the AND of them, and the one field to gate on. */
const Ok = (what: string) => z.boolean().describe(`Whether ${what} passes.`);

/** A two-state declaration: the lists it resolved to, or the sentence saying why it could not be read. */
const Declaration = (what: string, read: z.ZodRawShape) =>
  z
    .discriminatedUnion("state", [
      z.object({ state: z.literal("read").describe("The declaration parsed."), ...read }).describe(`${what}, read.`),
      z
        .object({
          state: z.literal("invalid").describe("The declaration is present and malformed."),
          problem: z.string().describe("What is wrong with it, naming the entry."),
        })
        .describe(`${what}, present and unreadable.`),
    ])
    .describe(`${what} in this Worker's \`pithy.config.ts\`, or why it could not be read.`);

/**
 * One Worker in `project.health`: its five checks, each finding list with its `fix` (`healthWithFixes`), or
 * the fact that it could not be checked at all.
 */
const WorkerHealthPayload = z
  .discriminatedUnion("state", [
    z
      .object({
        state: z.literal("checked").describe("The plan was built and every check ran."),
        worker: z.string().describe("The Worker's name, as `pithy worker list` shows it."),
        directory: z
          .string()
          .describe("The Worker's directory under `apps/`, which `--worker` takes and every `fix` names."),
        ok: z.boolean().describe("The AND of its five checks."),
        config: z
          .object({
            ok: Ok("its config"),
            drift: HealthFinding("capability whose options `pithy.config.ts` is missing", {
              capability: z.string().describe("The capability."),
              keys: z.array(z.string().describe("An option key.")).describe("The options it is missing."),
            }),
          })
          .describe("Its `pithy.config.ts` against every capability schema."),
        bindings: z
          .object({
            ok: Ok("its bindings"),
            missing: HealthFinding("binding missing from `wrangler.jsonc`", {
              name: z.string().describe("The binding name."),
              type: z.string().describe("The kind of Cloudflare resource it refers to."),
              envs: z.array(z.string().describe("An environment.")).describe("The environments it is missing from."),
            }),
            missingExports: z
              .array(z.string().describe("A class name."))
              .describe("Durable Object classes `wrangler.jsonc` binds that its entry does not export."),
            declinedBindings: Declaration("`declinedBindings`", {
              declines: Fixed("declined optional binding, resolved"),
            }),
            generatedValues: Declaration("`pinnedBindings`", {
              drift: z
                .array(GeneratedValueDrift.extend({ fix: DoctorFix }))
                .describe("Every generated binding value the kit would write differently, each with its `fix`."),
              stalePins: HealthFinding("pin that keeps nothing", {
                name: z.string().describe("The binding named in `pinnedBindings`."),
                reason: z.string().describe("The adopter's own reason."),
              }),
            }),
          })
          .describe("Its `wrangler.jsonc` bindings against what it composes."),
        migrations: z
          .object({ ok: Ok("its migrations"), environments: Fixed("environment's migrations") })
          .describe("Its migrations, per environment."),
        entitlements: z
          .object({ ok: Ok("its entitlement gates"), gap: EntitlementGap })
          .describe("Gated routes against a provider."),
        prerequisites: z
          .object({
            ok: Ok("its prerequisites"),
            missing: z
              .array(MissingPrerequisite.extend({ fix: DoctorFix }))
              .describe("Every composed capability's missing peer, each with its `fix`."),
          })
          .describe("Every composed capability's peers."),
        scopes: ScopeGateHealth.extend({
          gates: HealthFinding("route gated on an `AuthContext` scope", ScopeGateFinding.shape),
        }).describe(ScopeGateHealth.description ?? ""),
        consent: ConsentHealth.extend({
          purposes: HealthFinding("purpose processed under consent", ConsentPurposeFinding.shape),
        })
          .optional()
          .describe("Its consent purposes against a consent record. Absent from a CLI older than consent."),
        agents: AgentEndpointHealth,
      })
      .describe("A Worker whose checks ran."),
    z
      .object({
        state: z.literal("unavailable").describe("The plan could not be built, so nothing is known."),
        worker: z.string().describe("The Worker's name, as `pithy worker list` shows it."),
        directory: z.string().describe("The Worker's directory under `apps/`, which `--worker` takes."),
      })
      .describe("A Worker that could not be checked."),
  ])
  .describe("One Worker's health, or that it could not be checked.");

/** `project.health`: every Worker's checks and the project-wide ones, each finding with its `fix`. */
const ProjectHealthPayload = z
  .object({
    ok: z.boolean().describe("The AND of every check below. It fails the exit."),
    workers: z.array(WorkerHealthPayload).describe("One entry per Worker, in report order."),
    manifests: z
      .object({
        ok: Ok("every manifest"),
        faults: z
          .array(ManifestFault.extend({ fix: DoctorFix }))
          .describe("Every installed package whose manifest cannot be used, each with its `fix`."),
      })
      .describe("Installed packages whose `pithy.manifest.json` is present and unusable."),
    bindingScope: z
      .object({
        ok: Ok("every project-global binding"),
        split: Fixed("project-global binding a stanza names otherwise"),
        divergent: Fixed("project-global binding that opens more than one resource"),
        partial: z.boolean().describe("Whether some part of the answer could not be read."),
      })
      .describe("Resources the whole project shares, bound to more than one of it."),
    capabilityReach: z
      .object({
        ok: Ok("every composed capability's reach"),
        reachable: z.array(z.string().describe("A capability.")).describe("Every composed capability the CLI reaches."),
        unreachable: HealthFinding("composed capability installed nowhere the CLI resolves it", {
          capability: z.string().describe("The capability, as `pithy add` names it."),
          package: z.string().describe("The npm package that carries it."),
          workers: z.array(z.string().describe("A Worker.")).describe("Every Worker composing it."),
        }),
        split: HealthFinding("composed capability its Workers resolve at two or more versions", {
          capability: z.string().describe("The capability, as `pithy <capability>` names it."),
          package: z.string().describe("The npm package that carries it."),
          at: z
            .array(
              z
                .object({
                  worker: z.string().describe("A composing Worker."),
                  version: z.string().describe("The version its copy declares."),
                })
                .describe("One Worker's copy."),
            )
            .describe("Every composing Worker that resolves a copy, with its version."),
        }),
      })
      .describe("Composed capabilities the CLI can and cannot resolve."),
  })
  .describe("Each Worker's config, binding and migration health, and the project-wide checks.");

/** `pithy doctor --json`: every block of the report, as one object. `docs/commands/doctor.md`. */
const DoctorPayload = z
  .object({
    cli: z
      .object({
        installed: z.string().describe("The installed CLI version."),
        latest: z.string().nullable().describe("The latest known version, or `null` when none could be read."),
        installer: z.string().describe("How the CLI was installed — `brew`, `npm`, `bun`, …"),
        state: z.string().describe("Where the installed version stands against the latest."),
        upgradeCommand: z
          .string()
          .describe(
            "The command that upgrades it. For a CLI in the project's own `node_modules` that `pithy upgrade --packages` moves, the project's package command (`pithy upgrade --packages`, `pithy upgrade --packages --latest`, or `<package manager> install`); otherwise the installer's.",
          ),
      })
      .describe("The CLI itself."),
    shell: z.string().nullable().describe("The detected shell, `null` when none was."),
    alias: z
      .object({
        state: z.enum(["installed", "not-installed", "unknown"]).describe("Whether the `p.` alias is installed."),
        rcPath: z.string().nullable().describe("The rc file, absolute, or `null` when no shell was detected."),
        reason: z.string().nullable().describe("The refusal's own sentence on `unknown`, else `null`."),
      })
      .describe("The `p.` shortcut."),
    configDir: z.string().describe("The config directory."),
    stateFile: z.string().describe("The notifier state file."),
    notifier: z.enum(["enabled", "disabled"]).describe("Whether the update notifier is on."),
    offline: z.boolean().describe("Whether this run refused ambient credentials and the network."),
    project: z
      .looseObject({
        present: z.literal(true).describe("A project is here."),
        loadError: z.string().optional().describe("Why its config would not load. Instead of the two below."),
        capabilities: z
          .array(z.looseObject({}).describe("One installed capability — its versions, state and upgrade command."))
          .optional()
          .describe("Every installed capability."),
        health: ProjectHealthPayload.optional(),
      })
      .nullable()
      .describe("The project, or `null` outside one."),
    cloudflare: z
      .object({
        state: z.string().describe("Whether Cloudflare access works, or why not."),
        missing: z.array(z.string().describe("A missing credential.")).describe("Credentials not found."),
        tokenStatus: z.string().nullable().describe("The token's status, as Cloudflare reported it."),
        credentialSplit: z.looseObject({}).nullable().describe("Where each credential came from, when split."),
        configPath: z.string().nullable().describe("The credentials file this run resolved, absolute."),
        accountName: z.string().nullable().describe("The account nickname the project names."),
        accountMismatch: z.looseObject({}).nullable().describe("A pin the credentials contradict, or `null`."),
        credentialSource: z
          .string()
          .nullable()
          .describe("Whether the credentials came from the file, the environment, or a signed-in session."),
        session: z
          .object({
            profile: z.string().describe("The profile bound to this directory."),
            via: z.string().describe("`directory` when a binding matched, `default` when the default stood in."),
            email: z.string().nullable().describe("Who signed in, or `null`."),
            path: z.string().describe("The session file, absolute."),
          })
          .nullable()
          .optional()
          .describe("The profile bound here and who signed in to it, or `null` when no profile is bound."),
        credentialKind: z
          .string()
          .nullable()
          .optional()
          .describe("`session`, `account-token` or `user-token` — whether an audit row can name a person."),
        accountKeySources: z
          .object({
            SECRETS_STORE_ID: z
              .string()
              .nullable()
              .describe(
                "`file` (the `configPath` file), `environment`, `other-account` (the file holds one but names another account than the session's, so it went unused), or `null` when nothing set it.",
              ),
            R2_CREDENTIALS: z
              .string()
              .nullable()
              .describe(
                "`file` (the `configPath` file), `environment`, `other-account` (the file holds one but names another account than the session's, so it went unused), or `null` when nothing set it.",
              ),
          })
          .nullable()
          .optional()
          .describe("Where each account key came from, beside the pair. A bound profile reads its own file."),
        detail: z.string().describe("The sentence."),
      })
      .describe("Cloudflare access."),
    projectName: Check("The project name checked against every resource name, or `null` outside a project.", {
      state: State("`ok`, `misnamed`, `could-not-check`"),
      project: z.string().nullable().describe("The project name."),
      misnamed: Fixed("resource whose name leads with another project"),
      detail: z.string().describe("The sentence."),
    }),
    workerNames: Check("Each Worker's stamped names, or `null` outside a project.", {
      state: State("`ok`, `drifted`, `could-not-check`"),
      mismatches: Fixed("stamp that disagrees with its directory"),
      reserved: Fixed("stanza naming a capability's own host Worker"),
      convention: Findings("Worker still on wrangler's environment suffix"),
    }),
    featureRatelimitIds: Check("Rate-limit ids in the feature range, or `null` outside a project.", {
      state: State("`ok`, `reserved`, `could-not-check`"),
      findings: z.array(z.string().describe("One finding.")).describe("One sentence per id in the feature range."),
    }),
    testBindings: Check("Test bindings missing from vitest.workers.config.ts or stated incompletely, or `null`.", {
      state: State("`ok`, `missing`, `could-not-check`"),
      missing: z
        .array(
          z
            .object({
              capability: z.string().describe("The composed capability."),
              workers: z.array(z.string().describe("A Worker's name.")).describe("The Workers composing it."),
              bindings: z.array(z.string().describe("A binding name.")).describe("The bindings the config lacks."),
              incomplete: z
                .array(z.string().describe("A binding name."))
                .describe("The rate limiters the config states without a namespace_id."),
              detail: z.string().describe("The sentence."),
              fix: DoctorFix,
            })
            .describe("One capability whose test bindings are missing or incomplete."),
        )
        .describe("One entry per capability."),
      findings: z.array(z.string().describe("One finding.")).describe("One sentence per capability."),
    }),
    rootImports: Check("Packages vitest.workers.config.ts imports that the project root does not resolve, or `null`.", {
      state: State("`ok`, `unresolved`, `could-not-check`"),
      unresolved: z
        .array(
          z
            .object({
              file: z.string().describe("The config, from the project root."),
              package: z.string().describe("The package the import resolves through."),
              declared: z
                .boolean()
                .describe("Whether the root package.json declares it, so only the install is missing."),
              line: z
                .string()
                .nullable()
                .describe(
                  "The devDependencies line to add, at a workspace member's range, or `null` when there is none.",
                ),
              detail: z.string().describe("The sentence."),
              fix: DoctorFix,
            })
            .describe("One package the root does not resolve."),
        )
        .describe("One entry per package, in import order."),
      findings: z.array(z.string().describe("One finding.")).describe("One sentence per package."),
    }),
    expoReact: Check("Expo apps whose React is not the version their React Native renderer takes, or `null`.", {
      state: State("`ok`, `mismatched`, `could-not-check`"),
      mismatched: z
        .array(
          z
            .object({
              app: z.string().describe("The app's directory, from the project root."),
              renderer: z.string().describe("The React version React Native's renderer was built from."),
              react: z.string().describe("The React the app resolves."),
              reactDom: z
                .string()
                .nullable()
                .describe("The React DOM the app resolves, or `null` when it has none installed."),
              command: z
                .string()
                .describe(
                  "The `expo install` command that pins React, the React DOM it has and their types, run in the app.",
                ),
              detail: z.string().describe("The sentence."),
              fix: DoctorFix,
            })
            .describe("One Expo app whose React or React DOM differs from its renderer."),
        )
        .describe("One entry per mismatched app, in member order."),
      findings: z.array(z.string().describe("One finding.")).describe("One sentence per app."),
    }),
    localLakehouse: Check(
      `Whether the DuckDB packages \`${commandName("dev")}\` runs a composed lakehouse on are installed, or \`null\`.`,
      {
        state: State("`ok`, `missing`, `not-composed`, `could-not-check`"),
        missing: z.array(z.string().describe("A package.")).describe("The DuckDB packages not installed."),
        command: z
          .string()
          .nullable()
          .describe("The install command that adds them, run at the project root, or `null` when nothing is missing."),
        findings: z.array(z.string().describe("One finding.")).describe("One sentence, when a package is missing."),
      },
    ),
    keptSnapshots: Check(
      "Which composed lakehouse tables keep every snapshot, so a row deleted from one stays in R2, or `null`.",
      {
        state: State("`ok`, `keeps`, `not-composed`, `could-not-check`"),
        tables: z
          .array(
            z
              .object({
                lakehouse: z.string().describe("The lakehouse, as defineLakehouse names it."),
                table: z.string().describe("The table, as defineTable names it."),
              })
              .describe("One table that keeps every snapshot."),
          )
          .describe("Each table declared with `maintenance: { snapshotExpiration: false }`."),
        findings: z.array(z.string().describe("One finding.")).describe("One sentence per table."),
      },
    ),
    duplicateCapabilities: Check(
      "Capabilities the project root declares as a runtime dependency beside a Worker that declares them, or `null`.",
      {
        state: State("`ok`, `duplicated`, `could-not-check`"),
        duplicates: z
          .array(
            z
              .object({
                package: z.string().describe("The capability's npm package."),
                members: z
                  .array(z.string().describe("A workspace member, from the project root: `.` for the root."))
                  .describe("The root, then each Worker declaring it in `dependencies`."),
                detail: z.string().describe("The sentence."),
                fix: DoctorFix,
              })
              .describe("One capability declared twice."),
          )
          .describe("One entry per capability, in the root's declaration order."),
        findings: z.array(z.string().describe("One finding.")).describe("One sentence per capability."),
      },
    ),
    varStanzas: Check(
      "Vars a Worker's wrangler.jsonc stanza drops, holds at a value its declaration refuses, or holds at the top level's value where its declaration gives that environment its own, or `null` outside a project.",
      {
        state: State("`ok`, `faulty`, `could-not-check`"),
        vars: z
          .array(
            z
              .object({
                worker: z.string().describe("The Worker's `apps/<name>` directory."),
                kind: z
                  .enum(["missing", "invalid", "copied"])
                  .describe(
                    "`missing` when the stanza lacks the var, `invalid` when its value is refused, `copied` when it holds the top level's value in place of its environment's own.",
                  ),
                stanza: z.string().describe("`vars` for the top level, `env.<name>` for an environment."),
                name: z.string().describe("The var."),
                declared: z
                  .boolean()
                  .optional()
                  .describe("Whether the Worker or a capability it composes declares it. On `missing` only."),
                line: z
                  .string()
                  .optional()
                  .describe("The line to set in the stanza's `vars`. On `missing` and `copied`."),
                value: z.unknown().optional().describe("The value the stanza holds. On `invalid` and `copied`."),
                problem: z.string().optional().describe("Why the declaration refuses it. On `invalid` only."),
                detail: z.string().describe("The sentence."),
                fix: DoctorFix,
              })
              .describe("One var one stanza lacks or holds wrongly."),
          )
          .describe("One entry per finding, each Worker's top level first, then each environment."),
        findings: z.array(z.string().describe("One finding.")).describe("One sentence per finding."),
      },
    ),
    biomeIncludes: Check("Biome exclusions that would skip every file of a checkout, or `null` outside a project.", {
      state: State("`ok`, `unanchored`, `could-not-check`"),
      findings: z
        .array(z.string().describe("One finding."))
        .describe("One sentence per unanchored directory exclusion, naming the file and the lines to write."),
    }),
    snappyAliases: Check(
      "Workers composing a lakehouse with `schedules: true` whose wrangler.jsonc does not alias `hysnappy`, or `null` outside a project.",
      {
        state: State("`ok`, `missing`, `not-composed`, `could-not-check`"),
        missing: z
          .array(z.string().describe("A Worker's name."))
          .describe("The Workers that need the alias and lack it."),
        findings: z.array(z.string().describe("One finding.")).describe("One sentence per Worker, naming the fix."),
      },
    ),
    docsMcp: Check("AI clients the docs server is not connected to, or `null` outside a project.", {
      state: State("`ok`, `unconnected`, `could-not-check`"),
      findings: z
        .array(z.string().describe("One finding."))
        .describe("One line per unconnected client, naming the files read and the command."),
      clients: z
        .array(
          z
            .object({
              client: z.string().describe("The id `pithy docs connect --client` takes."),
              label: z.string().describe("The name a person knows it by."),
              paths: z
                .array(z.string().describe("A file, absolute."))
                .describe("Every file the check read for it, one per scope. None carries an entry."),
              fix: z.string().describe("The command that connects it."),
            })
            .describe("One unconnected client."),
        )
        .describe("The same clients as `findings`, as data, in the same order."),
      detail: z.string().describe("The sentence."),
    }),
    selfBinding: Check("The `SELF` binding `administersItself` needs, or `null` outside a project.", {
      state: State("`ok`, `unbound`, `could-not-check`"),
      declared: z.boolean().describe("Whether the root config says `administersItself` at all."),
      missing: Fixed("stanza binding no `SELF`"),
    }),
    declaredNames: Check(
      "Each declared D1, R2 and queue name against the one provisioning composes for that Worker, or `null` outside a project. Never fails the exit.",
      {
        state: State("`ok`, `drifted`, `could-not-check`"),
        mismatches: Fixed("stanza naming a resource other than the one provision would name for that Worker"),
        unrecognized: Fixed("`ownBindings` entry naming nothing the Worker composes"),
      },
    ),
    serviceBindings: Check(
      "Every app's service bindings, held to the Workers they call, or `null` outside a project.",
      {
        state: State("`ok`, `faulty`, `could-not-check`"),
        faults: Fixed(
          "service binding that cannot land — a loop, a target that is no Worker, a kit Worker that is not deployed",
        ),
      },
    ),
    hostBindings: Check(
      "Each Worker's Workflow bindings into the kit hosts, held to the host that reads its database, or `null` outside a project.",
      {
        state: State("`ok`, `stale`, `could-not-check`"),
        stale: Fixed("Workflow binding into the kit host that reads another database; redeploy after the fix"),
      },
    ),
    environments: Check("The declared environments against each Worker's stanzas, or `null` outside a project.", {
      state: State("`ok`, `drifted`, `could-not-check`"),
      declared: z.array(z.string().describe("An environment.")).describe("The environments the root config names."),
      drift: Fixed("Worker-and-environment that disagrees"),
    }),
    turnstileSitekeys: Check("Turnstile sitekeys nothing renders or nothing reads, or `null`.", {
      state: State("`ok`, `findings`, `could-not-check`"),
      unrendered: Fixed("build rendering no widget"),
      stranded: Fixed("sitekey var nothing reads"),
      detail: Lines,
    }),
    supportSearchTriggers: Check("Support search triggers per environment, or `null`.", {
      state: State("`ok`, `not-applicable`, `findings`, `could-not-check`"),
      environments: Fixed("deployed environment"),
      detail: Lines,
    }),
    secretTables: Check("Declared secret tables and each environment's key-version answer, or `null`.", {
      state: State("`ok`, `not-applicable`, `findings`, `could-not-check`"),
      declared: z
        .array(z.looseObject({}).describe("One declared table, with its Worker, its keys and its secret names."))
        .describe("Every declared table."),
      environments: Fixed("environment's answer"),
      detail: Lines,
    }),
    secretRotations: Check("Each deployed environment's failed secret rotations, as codes, or `null`.", {
      state: State("`ok`, `not-applicable`, `findings`, `could-not-check`"),
      environments: Fixed("environment's answer"),
      detail: Lines,
    }),
    auditSinks: Check("Audit sinks and whether each deployed environment holds each sink's token, or `null`.", {
      state: State("`ok`, `not-applicable`, `findings`, `could-not-check`"),
      sinks: Fixed("sink a Worker declares"),
      secrets: Fixed("deployed environment's answer for one token"),
      detail: Lines,
    }),
    paymentsAllowances: Check("Payments meters and unrestricted subjects per environment, or `null`.", {
      state: State("`ok`, `not-applicable`, `could-not-check`"),
      meters: Fixed("meter of a Worker that composes payments"),
      environments: Fixed("deployed environment"),
      detail: Lines,
    }),
    environmentInheritance: Check("Non-inherited keys a stanza does not repeat, or `null`.", {
      state: State("`ok`, `unrepeated`, `could-not-check`"),
      unrepeated: Fixed("key a stanza does not repeat"),
    }),
    environmentConfigs: Check("Declared environments whose config throws when composed, or `null`.", {
      unresolved: Fixed("environment whose config throws"),
      detail: Lines,
    }),
    origins: Check("Named against served origins, or `null` outside a project.", {
      state: State("`ok`, `drifted`, `could-not-check`"),
      drift: Fixed("Worker-and-environment whose origins disagree"),
    }),
    workflows: Check("Declared Workflows and crons against each stanza, or `null` outside a project.", {
      state: State("`ok`, `drifted`, `could-not-check`"),
      drift: Fixed("Worker-and-environment whose table disagrees"),
    }),
    attestation: Check("Production environments whose auth sets attestation to `test`, or `null` outside a project.", {
      state: State("`ok`, `findings`, `could-not-check`"),
      findings: Fixed("Worker-and-environment set to test"),
    }),
    guestSignIn: Check(
      "Production environments offering guest sign-in with neither attestation nor Turnstile, or `null` outside a project.",
      {
        state: State("`ok`, `findings`, `could-not-check`"),
        findings: z
          .array(
            z
              .looseObject({
                worker: z.string().describe("The Worker's `apps/` directory name."),
                environment: z.string().describe("The production environment with no gate."),
                detail: z.string().describe("The sentence, with the remedy."),
                fix: DoctorFix,
              })
              .describe("One Worker and production environment where anyone can open accounts."),
          )
          .describe("Every Worker and production environment with no gate."),
      },
    ),
    extensions: Check("The capability extensions each Worker composes, or `null`.", {
      extensions: Findings("extension"),
    }),
    devPreferences: Check("The `dev.json` this project resolves, or `null` outside a project.", {
      state: State("`present`, `absent`, `could-not-check`"),
      path: z.string().optional().describe("The file, absolute."),
      detail: z.string().describe("The sentence."),
    }),
    portsRegistry: Check("The machine's dev port registry.", {
      path: z.string().describe("The registry file, absolute."),
      present: z.boolean().describe("Whether it exists."),
      detail: z.string().nullable().describe("The sentence, or `null` when there is nothing to say."),
    }),
    devSecretsFile: Check("The dev secrets file, or `null` outside a project.", {
      path: z.string().optional().describe("The file, absolute."),
      present: z.boolean().optional().describe("Whether it exists."),
    }),
    devSecrets: Check("The dev-secrets findings, or `null` when nothing composes secrets.", {
      healthy: z.boolean().optional().describe("The one field to gate on — every fault in this block."),
    }),
    secretBindings: Check("Registry secrets a declared environment does not bind, or `null`.", {
      state: State("`ok`, `unbound`, `could-not-check`"),
      missing: Fixed("unbound secret"),
      detail: Lines,
    }),
    settings: Check("Settings each composed capability checks, or `null` when none declares a check.", {
      state: State("`ok`, `faults`, `could-not-check`"),
      account: z.looseObject({}).describe("Whether the account tier ran, and why not."),
      checked: Findings("worker-and-capability pair checked"),
      findings: Fixed("setting that does not work"),
      unchecked: Findings("worker-and-capability-and-tier nobody could answer for"),
      detail: z.string().describe("The sentence for the account tier."),
    }),
    sharedRuntimes: Check("Duplicated copies of zod, kysely and hono, or `null`.", {
      duplicated: z.array(z.string().describe("A package name.")).describe("Each one resolved more than once."),
      copies: z
        .record(z.string().describe("A package name."), z.array(z.string().describe("A directory.")).describe("Where."))
        .describe("Every directory each one resolved from."),
      detail: z.string().describe("The sentence."),
    }),
    localDelivery: Check("Whether mail sent from this machine leaves it, or `null`.", {
      live: z.boolean().describe("Whether a message sent from here leaves it, from every host that sends one."),
      capability: z.string().describe("The capability that answers for delivery."),
      detail: z.string().describe("The sentence."),
      hosts: z
        .array(
          z
            .object({
              host: z.string().describe("The host's dev-set name: the capability, or `<owner>---<capability>`."),
              live: z.boolean().describe("Whether a message this host sends leaves the machine."),
              detail: z.string().describe("Its sentence."),
            })
            .describe("The verdict for one sending host."),
        )
        .describe(
          "The verdict for each sending host. A host one Worker has to itself is decided by that Worker's config.",
        ),
    }),
    devVarsLocal: Check("Every `.dev.vars.local` key, classified, or `null`.", {}),
    devVars: Check("The root `.dev.vars` classification, names only, or `null`.", {
      empty: z
        .array(
          z
            .object({
              worker: z.string().describe("The Worker that gets no values."),
              file: z.string().describe("Its generated `.dev.vars`, relative to the project root."),
              fix: DoctorFix,
            })
            .describe("One Worker whose generated `.dev.vars` holds nothing."),
        )
        .optional()
        .describe("Every Worker whose generated `.dev.vars` holds nothing, each with the `fix` that seeds it."),
    }),
    os: z.string().describe("The operating system and its version."),
    runtime: z
      .object({
        name: z.string().describe("`Bun` or `Node`."),
        version: z.string().describe("Its version."),
        nodeCompat: z.string().nullable().describe("The Node version it emulates, or `null` on Node."),
      })
      .describe("The interpreter that ran."),
    node: z.string().describe("The Node version it emulates."),
    failures: DoctorFailures,
  })
  .describe("What `pithy doctor --json` writes — every block of the report.");

export default withContract(
  defineCommand({
    meta: { name: "doctor", description: "Check the toolchain, project, and for a new CLI version" },
    args: {
      worker: { type: "string", description: "Check only this worker (default: every worker under apps/)" },
      "disable-notifier": { type: "boolean", default: false, description: "Turn off the update notifier (persisted)" },
      "enable-notifier": {
        type: "boolean",
        default: false,
        description: "Turn the update notifier back on (persisted)",
      },
      // No `default: false`. An unpassed flag has to stay absent so `PITHY_OFFLINE` can answer, and citty's
      // default would make every run an explicit "not offline" that overrode the variable.
      offline: { type: "boolean", description: "Use no ambient credentials and make no network call" },
      json: { type: "boolean", default: false, description: "Machine-readable output" },
    },
    run: ({ args }) =>
      withErrorReporting(args.json, async () => {
        if (args["disable-notifier"] && args["enable-notifier"]) {
          throw new ValidationError({
            message: "Pass either --disable-notifier or --enable-notifier, not both.",
            action: "Choose one.",
          });
        }
        const file = stateFilePath();
        if (args["disable-notifier"]) await setNotifierFlag(file, false);
        if (args["enable-notifier"]) await setNotifierFlag(file, true);

        const report = await buildDoctorReport({
          projectDir: process.cwd(),
          stateFile: file,
          ...(args.worker ? { worker: args.worker } : {}),
          ...(args.offline === undefined ? {} : { offline: args.offline }),
        });
        const output = args.json ? formatJsonLine(renderDoctorJson(report)) : renderDoctorText(report);
        process.stdout.write(`${output}\n`);

        const code = doctorExitCode(report);
        if (code !== 0) process.exit(code);
      }),
  }),
  {
    output: "document",
    // 2: a generated value's `type` is any `BindingType`, which grew seven kinds.
    // 3: `failures[].check` takes `serviceBindings`, the block that holds every app's service bindings.
    // 4: a generated value's `type` takes `artifacts`, the binding kind for a namespace of repositories.
    // 5: `failures[].check` takes `secretRotations`, where a field-key version still live at the next rotation fails
    //    the exit.
    // 6: `failures[].check` takes `hostBindings`, where a Workflow binding into the wrong kit host fails the exit.
    // 7: `biomeIncludes`, and `failures[].check` takes it, where a Biome exclusion that skips every file of a checkout
    //    fails the exit.
    // 8: `failures[].check` takes `varStanzas`, where a declared Worker var a stanza lacks, holds at the top level's
    //    value, or holds at a value its schema refuses fails the exit.
    // 9: `attestation`, and `failures[].check` takes it, where a production environment whose auth sets attestation
    //    to `test` fails the exit.
    // 10: `snappyAliases`, and `failures[].check` takes it, where a Worker composing a scheduling lakehouse with no
    //    `hysnappy` alias fails the exit.
    schemaVersion: 10,
    payload: DoctorPayload,
    // The default run, as every contract's `mutates` is (`commandContract.ts`). It writes nothing of the
    // project's, the account's or a database's: the update-notifier cache it refreshes is the CLI's own
    // bookkeeping, which any command may write. `--disable-notifier` and `--enable-notifier` persist a
    // preference in that same file, and each says so in its description.
    mutates: false,
    idempotent: true,
    needsNetwork: true,
    flagGroups: [
      {
        kind: "atMostOne",
        flags: ["--disable-notifier", "--enable-notifier"],
        rule: "Pass either --disable-notifier or --enable-notifier, not both.",
      },
    ],
  },
);

// Re-export the shared plan-builder reference so a test can assert the engine is shared with upgrade.
export { buildReconcilePlan };
