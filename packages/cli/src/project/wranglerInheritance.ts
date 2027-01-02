// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BindingType, type SeedPolicy, seedPolicy } from "@pithy-sh/core/src/capability/bindings";
import { InternalError } from "@pithy-sh/core/src/error/pithyError";
import { FEATURE_ENVIRONMENT, LOCAL_ENVIRONMENT } from "@pithy-sh/core/src/naming/environment";
import { ENVIRONMENT_VAR, PROJECT_VAR, WORKER_VAR } from "@pithy-sh/core/src/worker/identity";
import { WRANGLER_KEYS } from "./bindingEntries";
import { rateLimitNamespaceId } from "./rateLimitIds";
import { setStanzaVar, stanzaVarsOf } from "./stanzaVars";

/**
 * **What an `env.<name>` stanza does not inherit from the top level of a `wrangler.jsonc`**.
 *
 * Most of a `wrangler.jsonc` flows down: declare `compatibility_date`, `observability` or `triggers` once
 * at the top and every environment has it. A minority does not. Those keys are taken from the stanza
 * alone, and a key declared at the top level and omitted from an environment is simply **absent** in that
 * environment — whatever the top level says, with no error and, at deploy time, one warning in a stream
 * nobody is reading.
 *
 * ## The list is written by hand and gated against wrangler
 *
 * {@link NOT_INHERITED_BY_ENVIRONMENTS} is the one place the kit states the rule. It is not derived from
 * wrangler at runtime: doctor must answer in a checkout with no wrangler installed, and a list derived
 * from its subject is a list nothing can contradict. `wranglerInheritance.test.ts` holds it to wrangler's
 * own `notInheritable(…)` call sites and to its `EnvironmentNonInheritable` interface, and fails when they
 * diverge.
 *
 * **That gate is the point, not an accessory to it.** A list read off a wrangler warning gets names wrong —
 * `observability` and `triggers` are both inherited — and only a comparison that runs keeps it right.
 *
 * ## Why the kit repeats these rather than teaching around them
 *
 * There is no way to make an environment inherit one. `env.<name>.vars` replaces the top-level block
 * rather than merging it, and the same is true of every key here. So the mechanism is repetition, and the
 * job of this module is to make repetition checkable — by `doctor/environmentInheritance.ts`, which
 * reports what a stanza did not repeat, and by `project/scaffold.ts`, which repeats it when it writes a
 * project's stanzas.
 */

/**
 * The wrangler config keys an `env.<name>` stanza never inherits from the top level.
 *
 * In wrangler's own order, which is the order they appear in `EnvironmentNonInheritable` — so a diff
 * against a later wrangler reads as an insertion rather than a reshuffle.
 *
 * Read from `wrangler@4.149.0`, which added `analytics` and `k2` and dropped `websearch`. Changing this by hand without a wrangler bump is how it was wrong before;
 * `wranglerInheritance.test.ts` is what says so.
 */
export const NOT_INHERITED_BY_ENVIRONMENTS: readonly string[] = [
  "define",
  "vars",
  "secrets",
  "durable_objects",
  "workflows",
  "cloudchamber",
  "containers",
  "kv_namespaces",
  "send_email",
  "queues",
  "connect",
  "r2_buckets",
  "d1_databases",
  "vectorize",
  "ai_search_namespaces",
  "ai_search",
  "agent_memory",
  "hyperdrive",
  "services",
  "analytics_engine_datasets",
  "browser",
  "analytics",
  "ai",
  "images",
  "media",
  "stream",
  "version_metadata",
  "unsafe",
  "mtls_certificates",
  "tail_consumers",
  "streaming_tail_consumers",
  "dispatch_namespaces",
  "pipelines",
  "k2",
  "secrets_store_secrets",
  "artifacts",
  "unsafe_hello_world",
  "flagship",
  "ratelimits",
  "worker_loaders",
  "vpc_services",
  "vpc_networks",
];

/** One non-inherited key a stanza did not repeat, and what that environment goes without. */
export interface UnrepeatedKey {
  /** The environment whose stanza omits it — the `env.<name>` key, not a declared-environment name. */
  env: string;
  /** The wrangler key, as it is written in the file. */
  key: string;
  /**
   * The bindings or variables the environment goes without, read out of the adopter's own top-level value.
   *
   * Empty when the value's shape names nothing this can read — a `queues` block, say. The finding still
   * stands; only the cost sentence gets shorter, which is honest. Inventing a name for it would not be.
   */
  carries: readonly string[];
}

/** A `wrangler.jsonc` read far enough to answer this question, and no further. */
interface WranglerShape {
  env?: Record<string, Record<string, unknown> | undefined>;
  [key: string]: unknown;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * **Does this top-level value declare anything an environment could lose?**
 *
 * An empty array or an empty object does not. The starter ships `"d1_databases": []` and
 * `"kv_namespaces": []` at the top level, and `pithy add` leaves them empty until a capability needs one —
 * so a check that matched wrangler exactly would open on every freshly scaffolded project with two
 * findings that cost nothing, which is the fastest way to teach an adopter to skip this block.
 *
 * **This is a deliberate divergence from wrangler's warning**, which fires on any value that is not
 * `undefined`. The rule this check states is *an environment must not silently go without something the
 * top level declares*, and an empty collection is not something. What it is not is a loophole: the moment
 * one binding lands in that array, the key is reported everywhere it is not repeated.
 */
function declaresSomething(value: unknown): boolean {
  if (value === undefined) return false;
  if (Array.isArray(value)) return value.length > 0;
  const record = asRecord(value);
  return record === null ? true : Object.keys(record).length > 0;
}

/** The binding or variable names inside a value, where its shape says them plainly. */
function carriedNames(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((entry) => {
      const binding = asRecord(entry)?.binding;
      return typeof binding === "string" ? [binding] : [];
    });
  }
  const record = asRecord(value);
  if (record === null) return [];
  // `version_metadata`, `browser`, `ai`, `images` — one binding, named on the object itself.
  if (typeof record.binding === "string") return [record.binding];
  // `durable_objects`, and anything else wrangler shapes as a named bindings array.
  if (Array.isArray(record.bindings)) {
    return record.bindings.flatMap((entry) => {
      const named = asRecord(entry);
      const name = named?.name ?? named?.binding;
      return typeof name === "string" ? [name] : [];
    });
  }
  // `vars` and `define`: a flat map of names to values. The primitive test is what keeps a `queues`
  // block — whose keys are `producers` and `consumers` — from being read as a list of binding names.
  const values = Object.values(record);
  const flat = values.length > 0 && values.every((entry) => asRecord(entry) === null && !Array.isArray(entry));
  return flat ? Object.keys(record) : [];
}

/**
 * The top-level entries a stanza must repeat: every non-inherited key whose value declares something.
 *
 * Returned as a fresh deep copy, because the caller is `scaffold.ts` writing the same value into two or
 * three stanzas beside the top level it came from — and a shared reference there is one edit reaching four
 * places in the file.
 *
 * Keys come back in the config's own order, so a stanza built from this reads like the top level it
 * mirrors rather than like this module's declaration order.
 */
export function topLevelKeysToRepeat(config: unknown): Record<string, unknown> {
  const record = asRecord(config);
  if (record === null) return {};
  const repeat: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (!NOT_INHERITED_BY_ENVIRONMENTS.includes(key)) continue;
    if (!declaresSomething(value)) continue;
    repeat[key] = structuredClone(value);
  }
  return repeat;
}

/**
 * Every non-inherited key this config declares at the top level and one of its stanzas does not repeat.
 *
 * **Stanzas, not the project's declared environments.** An environment the project declares and the Worker
 * has no stanza for is `checkEnvironments`' finding and gets its own line there; reporting it again
 * here, once per non-inherited key, would bury that one sentence under forty.
 *
 * A stanza *mentioning* the key is enough — repeating it with a different value is the whole point, and
 * repeating it with an empty one is a deliberate "this environment has none of these".
 */
export function unrepeatedKeys(config: unknown): UnrepeatedKey[] {
  const record = asRecord(config) as WranglerShape | null;
  if (record === null) return [];
  const stanzas = asRecord(record.env);
  if (stanzas === null) return [];
  const found: UnrepeatedKey[] = [];
  for (const [env, stanza] of Object.entries(stanzas)) {
    const declared = asRecord(stanza) ?? {};
    for (const [key, value] of Object.entries(record)) {
      if (!NOT_INHERITED_BY_ENVIRONMENTS.includes(key)) continue;
      if (!declaresSomething(value)) continue;
      if (declared[key] !== undefined) continue;
      found.push({ env, key, carries: carriedNames(value) });
    }
  }
  return found;
}

/**
 * One finding, as the sentence that fits it: the key, the environment, the cost, and the remedy.
 *
 * The cost is read out of the adopter's own value rather than from a table of prose per key. A
 * forty-one-entry table of what each key is for is a second hand-written list, kept in step with nothing —
 * and this way the line names `CF_VERSION_METADATA`, the binding the adopter's code actually reads, rather
 * than a paraphrase of what version metadata is.
 */
export function describeUnrepeatedKey(found: UnrepeatedKey): string {
  const without = found.carries.length > 0 ? found.carries.join(", ") : "it";
  return `${found.key} is at the top level and not in env.${found.env}. Environments do not inherit it, so ${found.env} deploys without ${without}. Repeat it in env.${found.env}.`;
}

/**
 * **The value a brand-new stanza starts a key at when no binding kind speaks for it** — the top level's, with
 * every list of entries emptied.
 *
 * The fallback, and only the fallback. A key a {@link BindingType} lives in takes its kind's {@link seedPolicy}
 * instead ({@link CARRIED_WHOLE}, {@link CARRIED_INTO_FEATURE}), because what an entry names is a fact about the
 * kind, not about the JSON shape wrangler gives it: `analytics_engine_datasets` is an array and names an
 * account-level dataset every environment shares, which this rule would empty. For a key the kit does
 * not model, a shape is still the only thing there is to read.
 *
 * Repeating a key is not the same as duplicating its value, and the difference is the whole of this function.
 * `vars` and `version_metadata` come down verbatim: `version_metadata` says the same thing in every environment, and
 * a var whose environments differ is rewritten after the seed by whatever owns it, `ENVIRONMENT` by
 * {@link stanzaFor} below and a var declared with `defineVars` by `applyDeclaredVars` (`project/workerVars.ts`), which
 * `pithy worker sync` runs on every tracked stanza and provisioning on the stanza it writes, a feature's included. A
 * `d1_databases` entry does not: it names one Cloudflare database by id, and carrying dev's id into a stanza for
 * `staging` would point staging at the database dev writes to. That is a *worse* defect than the absent binding
 * this module exists to fix — an absent binding fails loudly on the first request, a shared one corrupts quietly —
 * so a list starts empty and the writer fills in this environment's own entries.
 *
 * The nested pass is for the shapes that wrap their list in an object — `durable_objects.bindings`,
 * `queues.producers` / `.consumers` — which are lists by any other name.
 */
function seedValue(value: unknown): unknown {
  if (Array.isArray(value)) return [];
  const record = asRecord(value);
  if (record === null) return value;
  return Object.fromEntries(
    Object.entries(record).map(([key, entry]) => [key, Array.isArray(entry) ? [] : structuredClone(entry)]),
  );
}

/** The wrangler keys whose binding kind takes one of `policies`, in `BindingType`'s order. */
function keysWithPolicy(...policies: SeedPolicy[]): readonly string[] {
  return BindingType.options
    .map((option) => option.value)
    .filter((kind) => policies.includes(seedPolicy(kind)))
    .map((kind) => WRANGLER_KEYS[kind]);
}

/**
 * **The non-inherited keys whose entries are the same in every environment — carried into every new stanza whole.**
 *
 * Derived, never listed: the keys of every kind whose {@link seedPolicy} is `carry`, through {@link WRANGLER_KEYS}.
 * A table of names misses the next kind — `analytics_engine_datasets`, `mtls_certificates` and
 * `dispatch_namespaces` all name account-level resources that {@link seedValue}'s shape rule would empty, and each
 * would fail silently, because no capability's `requiredBindings` names them.
 *
 * A rate limiter is the model: its `simple` policy is the adopter's, stated once. Its `namespace_id` is the one part
 * that is not the same everywhere, and {@link stanzaFor} gives a declared environment's copy its own. `send_email`,
 * `hyperdrive` and `pipelines` are not here: each kind's policy is `branch` ({@link CARRIED_INTO_FEATURE}), because the top level's entry is dev's mail routing, dev's Postgres or dev's sink.
 * `workflows` and `queues` are not here either: a Workflow entry names `dev`'s Workflow, and a producer names
 * `dev`'s queue, so each is `provision` and refilled by the writer that owns its scope.
 */
export const CARRIED_WHOLE: readonly string[] = keysWithPolicy("carry");

/**
 * **What a feature's stanza carries whole: every `carry` key and every `branch` one.**
 *
 * A feature is a branch of `dev`, so it takes dev's decisions the way it takes `vars` — where its mail goes
 * included, and the database and sink dev reads and writes. A declared environment is not, so a `branch` key starts
 * empty there: seeding `env.prod` from the top level would write the address on a developer's laptop into
 * production's first stanza, and point production at dev's Postgres.
 * `provision/wranglerEnv.ts` reads this too, to refill a tracked `env.feature` that predates an entry.
 */
export const CARRIED_INTO_FEATURE: readonly string[] = keysWithPolicy("carry", "branch");

/** A config far enough to reach its stanzas. The caller casts back to whatever slice it cares about. */
interface StanzaHost {
  env?: Record<string, Record<string, unknown> | undefined>;
  [key: string]: unknown;
}

/**
 * Give each rate limiter copied into a new stanza this environment's own `namespace_id`, so it does not count
 * together with the top level's.
 *
 * Only an id that is exactly the one derived for the top level moves. Any other was chosen, or derived under another
 * project or Worker name, so it is copied as it is and `pithy doctor` compares the kit's own. The project and the
 * Worker are read from the identity vars the copy carries, and that match is what shows they are the right ones.
 */
function ownRateLimitIds(stanza: Record<string, unknown>, env: string): void {
  const vars = stanzaVarsOf(stanza);
  const project = vars?.[PROJECT_VAR];
  const worker = vars?.[WORKER_VAR];
  if (typeof project !== "string" || typeof worker !== "string" || !Array.isArray(stanza.ratelimits)) return;
  for (const entry of stanza.ratelimits) {
    const limiter = asRecord(entry);
    if (typeof limiter?.name !== "string") continue;
    const identity = { project, worker, binding: limiter.name };
    if (String(limiter.namespace_id) !== rateLimitNamespaceId({ ...identity, env: LOCAL_ENVIRONMENT })) continue;
    limiter.namespace_id = rateLimitNamespaceId({ ...identity, env });
  }
}

/**
 * **The one way to get at an environment's stanza — and the only place a stanza is created.**
 *
 * Every writer that creates a stanza comes through here, so each new stanza repeats what an environment does not
 * inherit; `ci/envStanzaWriters.test.ts` fails on a writer that does not.
 *
 * A stanza that is already there is handed back untouched — **an adopter's stanza is theirs**, and a
 * key they deliberately left out is a decision, not an omission. `pithy doctor` reports it; nothing here
 * writes over it. Only a stanza that did not exist a moment ago is seeded, because that one has no author
 * to disagree with.
 *
 * **`dev` is the top level.** Wrangler has no `env.dev` — the local environment *is* the outer object
 * ({@link LOCAL_ENVIRONMENT}) — so this hands it back, and a caller that loops over every environment a
 * project has needs no branch of its own.
 *
 * **What a seeded stanza starts with is its binding kinds' {@link seedPolicy}**: a `carry` kind's entries
 * whole, a `provision` kind's emptied for the provisioner to refill, and a `branch` kind's whole in a feature and
 * emptied in a declared environment. A key no kind lives in falls back to {@link seedValue}'s shape rule.
 *
 * The seeded `ENVIRONMENT` var is this environment's own, where the top level stamps one at all. Copying
 * `ENVIRONMENT: "dev"` into `env.staging` would leave every composition in staging reporting itself as dev
 * — repeating the key while breaking the thing it is read for. Where an adopter stamps no `ENVIRONMENT`,
 * none is invented.
 *
 * A declared environment's derived rate-limit ids become its own ({@link ownRateLimitIds}). A feature's are copied as
 * they are, because provisioning offsets them into the range features share.
 *
 * Mutates `config` and returns the live stanza, so the caller goes on writing into it.
 */
export function stanzaFor(config: unknown, env: string): Record<string, unknown> {
  const host = asRecord(config) as StanzaHost | null;
  if (host === null) {
    throw new InternalError({
      message: "A wrangler.jsonc stanza could not be read.",
      detail: `stanzaFor was asked for env.${env} of a config that is not an object.`,
    });
  }
  if (env === LOCAL_ENVIRONMENT) return host;
  host.env ??= {};
  // `asRecord`, not `!== undefined`: a hand-edited `"staging": null` is a stanza in name only, and handing
  // it back would hand every caller a null to write into. It is treated as the absence it is.
  const existing = asRecord(host.env[env]);
  if (existing !== null) return existing;
  // A feature carries `branch` keys too; a declared environment carries `carry` keys alone.
  const carried = env === FEATURE_ENVIRONMENT ? CARRIED_INTO_FEATURE : CARRIED_WHOLE;
  const seeded: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(topLevelKeysToRepeat(host))) {
    seeded[key] = carried.includes(key) ? value : seedValue(value);
  }
  if (typeof stanzaVarsOf(seeded)?.[ENVIRONMENT_VAR] === "string") setStanzaVar(seeded, ENVIRONMENT_VAR, env);
  if (env !== FEATURE_ENVIRONMENT) ownRateLimitIds(seeded, env);
  host.env[env] = seeded;
  return seeded;
}
