// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Capability } from "@pithy-sh/core/src/capability/capability";
import { InternalError } from "@pithy-sh/core/src/error/pithyError";
import type { WorkflowHostTemplate } from "@pithy-sh/core/src/workflow/host";
import { leaderboard } from "@pithy-sh/leaderboard/src/capability";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { DEPLOY_STAMP_VAR, UNFINISHED_STAMP } from "../provision/deployStamp";
import { fakeLeftoverAccount } from "../test-utils/leftoverAccount";
import { materializeKitPackage } from "../test-utils/linkKit";
import {
  type DeployKitOptions,
  deployKitWorkers,
  type KitDeployReport,
  kitDeployFailed,
  summarizeKitDeploy,
  summarizePlannedKitDeletion,
  summarizePlannedKitDeploy,
} from "./deployKit";
import { configFromArgs } from "./effectiveConfig";
import type { WorkerTarget } from "./workers";

/**
 * Leaderboard's rank worker through `pithy deploy`: the one kit Worker a composition may not need, and so the one a
 * deploy creates, leaves out, or deletes by what the config says. The registry entry, the resolver and the committed
 * template are the real ones; the network and wrangler are replaced.
 */

const DAILY = { key: "daily-points", direction: "desc", window: "0 0 * * *" } as const;
const FAMILY = { pattern: "level/:levelId", direction: "desc", window: "0 0 * * *", retainDays: 90 } as const;
const RETAINING = leaderboard({ boards: [{ ...DAILY, retain: 7 }], families: [FAMILY] });
const LIVE = leaderboard({ boards: [DAILY] });

const SCRIPT = "acme-prod-leaderboard";
const WORKFLOW = "acme-prod-leaderboard-rank";
const LEFT = { workers: [SCRIPT], workflows: [{ name: WORKFLOW, script_name: SCRIPT }] };

let kitCopy: string;
let projectDir: string;
/** Every config handed to `wrangler deploy --config`, parsed. */
let deployed: WorkflowHostTemplate[];
/** Each Worker's vars on the fake account, by script. */
let live: Map<string, Record<string, string>>;

beforeAll(async () => {
  kitCopy = await mkdtemp(join(tmpdir(), "pithy-deploy-leaderboard-copy-"));
  await materializeKitPackage(kitCopy, "leaderboard");
});

afterAll(async () => {
  await rm(kitCopy, { recursive: true, force: true });
});

beforeEach(async () => {
  projectDir = await mkdtemp(join(tmpdir(), "pithy-deploy-leaderboard-"));
  const scope = join(projectDir, "node_modules", "@pithy-sh");
  await mkdir(scope, { recursive: true });
  await symlink(join(kitCopy, "node_modules", "@pithy-sh", "leaderboard"), join(scope, "leaderboard"));
  deployed = [];
  live = new Map();
});

afterEach(async () => {
  await rm(projectDir, { recursive: true, force: true });
});

/** One app Worker, its prod stanza holding a database id and no address. */
async function app(name: string, databaseId = "db-1", extra: Partial<WorkerTarget> = {}): Promise<WorkerTarget> {
  const dir = join(projectDir, "apps", name);
  await mkdir(dir, { recursive: true });
  const stanza = { d1_databases: [{ binding: "DB", database_id: databaseId }] };
  await writeFile(join(dir, "wrangler.jsonc"), `${JSON.stringify({ name, env: { prod: stanza } })}\n`);
  return { name, dir, hasWrangler: true, ...extra };
}

/** One kit pass over `composes`, by app directory name. */
async function run(
  composes: Record<string, Capability[]>,
  options: Partial<DeployKitOptions> = {},
): Promise<KitDeployReport> {
  const workers = options.workers ?? [await app("api")];
  return deployKitWorkers({
    projectDir,
    project: "acme",
    env: "prod",
    account: null,
    workers,
    capabilitiesFor: async (dir) => composes[dir.split("/").at(-1) as string] ?? [],
    readVars: async (script) => live.get(script) ?? null,
    writeVar: async (script, name, value) => void live.set(script, { ...live.get(script), [name]: value }),
    runDeploy: async (args) => {
      const config = JSON.parse(await readFile(configFromArgs(args) as string, "utf8")) as WorkflowHostTemplate;
      deployed.push(config);
      live.set(config.name, { ...(config.vars as Record<string, string>) });
    },
    leftoverAccount: fakeLeftoverAccount().on,
    ...options,
  });
}

describe("a leaderboard whose config needs the rank worker", () => {
  test("is deployed it, with its Workflow, cron, database and board config, for a Worker with no address", async () => {
    const report = await run({ api: [RETAINING] });
    expect(report.problems).toEqual([]);
    expect(report.workers).toEqual([
      {
        capability: "leaderboard",
        worker: SCRIPT,
        outcome: "deployed",
        reason: "It was not on the account.",
        prunes: ["daily-points keeps 7 windows", "level/:levelId keeps 90 days"],
      },
    ]);
    const [config] = deployed;
    expect(config?.name).toBe(SCRIPT);
    expect(config?.workflows).toEqual([{ binding: "RANK_REFRESH", name: WORKFLOW, class_name: "RankRefreshWorkflow" }]);
    expect(config?.triggers?.crons).toEqual(["0 * * * *"]);
    expect(config?.d1_databases).toEqual([{ binding: "DB", database_name: "pithy-app", database_id: "db-1" }]);
    expect(config?.vars?.ENVIRONMENT).toBe("prod");
    expect(JSON.parse(config?.vars?.LEADERBOARD_CONFIG as string)).toEqual(
      JSON.parse(JSON.stringify(RETAINING.leaderboardConfig)),
    );
  });

  test("runs on the materialize schedule, and a board set that prunes nothing names no rule", async () => {
    const report = await run({ api: [leaderboard({ boards: [DAILY], rank: { materialize: "*/15 * * * *" } })] });
    expect(deployed[0]?.triggers?.crons).toEqual(["*/15 * * * *"]);
    expect(report.workers[0]).not.toHaveProperty("prunes");
  });

  test("prints one line per board or family the new worker prunes, and none once it is live", async () => {
    const [row] = (await run({ api: [RETAINING] })).workers;
    expect(summarizeKitDeploy(row as never)).toBe(
      `${SCRIPT}: deployed. It was not on the account.\n  daily-points keeps 7 windows.\n  level/:levelId keeps 90 days.`,
    );
    expect(live.get(SCRIPT)?.[DEPLOY_STAMP_VAR]).toBeDefined();

    const again = await run({ api: [RETAINING] });
    expect(again.workers.map((one) => [one.outcome, one.prunes])).toEqual([["unchanged", undefined]]);

    const tighter = await run({ api: [leaderboard({ boards: [{ ...DAILY, retain: 3 }] })] });
    expect(tighter.workers.map((one) => [one.outcome, one.prunes])).toEqual([["deployed", undefined]]);
  });

  test("prints the rules when nothing says the worker was already live", async () => {
    const rules = ["daily-points keeps 7 windows", "level/:levelId keeps 90 days"];
    const unanswered = async (): Promise<never> => {
      throw new InternalError({ message: "No answer." });
    };
    // wrangler's own login, a token that cannot read Workers, and a deploy that failed after its upload.
    const login = await run({ api: [RETAINING] }, { readVars: undefined, writeVar: undefined });
    expect(login.workers).toEqual([expect.objectContaining({ outcome: "deployed", prunes: rules })]);
    const refused = await run({ api: [RETAINING] }, { readVars: unanswered });
    expect(refused.workers).toEqual([expect.objectContaining({ outcome: "deployed", prunes: rules })]);
    live.set(SCRIPT, { [DEPLOY_STAMP_VAR]: UNFINISHED_STAMP });
    expect((await run({ api: [RETAINING] })).workers[0]?.prunes).toEqual(rules);

    const planned = await run({ api: [RETAINING] }, { readVars: undefined, dryRun: true });
    expect(planned.planned?.map((one) => one.prunes)).toEqual([rules]);
  });

  test("--force names the rules only when it creates the worker", async () => {
    const first = await run({ api: [RETAINING] }, { force: true });
    expect(first.workers[0]?.prunes).toHaveLength(2);
    const second = await run({ api: [RETAINING] }, { force: true });
    expect(second.workers[0]).toMatchObject({ outcome: "deployed" });
    expect(second.workers[0]).not.toHaveProperty("prunes");
  });

  test("a dry run plans it with the same rules, and ships nothing", async () => {
    const report = await run({ api: [RETAINING] }, { dryRun: true });
    expect(report.workers).toEqual([]);
    expect(report.deletions).toBeUndefined();
    expect(report.planned?.map(summarizePlannedKitDeploy)).toEqual([
      `${SCRIPT}: would deploy. It was not on the account.\n  daily-points keeps 7 windows.\n  level/:levelId keeps 90 days.`,
    ]);
    expect(deployed).toEqual([]);
  });

  test("with no database id yet, the skip names pithy provision, since leaderboard has none of its own", async () => {
    const report = await run({ api: [RETAINING] }, { workers: [await app("api", "<database_id>")] });
    expect(report.workers).toEqual([
      expect.objectContaining({ outcome: "skipped", reason: expect.stringContaining("prod has no DB database yet.") }),
    ]);
    expect(report.workers[0]?.reason).not.toContain("leaderboard provision");
  });

  test("a Worker that owns its database gets a rank worker of its own, bound to it", async () => {
    const workers = [await app("api"), await app("two", "db-two", { ownBindings: ["DB"] })];
    const report = await run({ api: [RETAINING], two: [RETAINING] }, { workers });
    expect(report.workers.map((row) => [row.worker, row.owner, row.outcome])).toEqual([
      [SCRIPT, undefined, "deployed"],
      ["acme-prod-two---leaderboard", "two", "deployed"],
    ]);
    expect(deployed.map((config) => [config.d1_databases?.[0]?.database_id, config.workflows?.[0]?.name])).toEqual([
      ["db-1", WORKFLOW],
      ["db-two", "acme-prod-two---leaderboard-rank"],
    ]);
  });
});

/** The config is read from a real file: a stubbed composition has no environment to get wrong. */
describe("a config that varies by environment", () => {
  /** One app Worker whose `boards[0]` is `prod` in prod and `other` in every other environment. */
  async function varying(prod: object, other: object): Promise<WorkerTarget> {
    const worker = await app("api");
    const source = `import { leaderboard } from "@pithy-sh/leaderboard/src/capability";
const board = process.env.ENVIRONMENT === "prod" ? ${JSON.stringify(prod)} : ${JSON.stringify(other)};
export default { capabilities: [leaderboard({ boards: [board] })] };
`;
    await writeFile(join(worker.dir, "pithy.config.ts"), source);
    return worker;
  }

  test("deploys what prod's config keeps, and never dev's limits", async () => {
    const workers = [await varying({ ...DAILY, retain: 30 }, { ...DAILY, retain: 1 })];
    const report = await run({}, { workers, capabilitiesFor: undefined });
    expect(report.problems).toEqual([]);
    expect(report.workers[0]?.prunes).toEqual(["daily-points keeps 30 windows"]);
    expect(JSON.parse(deployed[0]?.vars?.LEADERBOARD_CONFIG as string).boards[0].retain).toBe(30);
  });

  test("keeps the worker prod needs when dev needs none", async () => {
    const cf = fakeLeftoverAccount(LEFT);
    const workers = [await varying({ ...DAILY, retain: 7 }, DAILY)];
    const report = await run({}, { workers, capabilitiesFor: undefined, leftoverAccount: cf.on });
    expect(report.workers.map((row) => [row.worker, row.outcome])).toEqual([[SCRIPT, "deployed"]]);
    expect(cf.deleted).toEqual([]);
  });

  test("ships none for a prod that keeps everything when dev prunes", async () => {
    const workers = [await varying(DAILY, { ...DAILY, retain: 1 })];
    expect(await run({}, { workers, capabilitiesFor: undefined })).toEqual({ workers: [], problems: [] });
    expect(deployed).toEqual([]);
  });
});

describe("an apps/leaderboard Worker of the project's own", () => {
  /** The scaffolded shape: deployed in prod under the very name the shared rank worker takes. */
  async function scores(): Promise<WorkerTarget> {
    const dir = join(projectDir, "apps", "leaderboard");
    await mkdir(dir, { recursive: true });
    const config = { name: "acme-leaderboard", env: { prod: { name: SCRIPT } } };
    await writeFile(join(dir, "wrangler.jsonc"), JSON.stringify(config));
    return { name: "acme-leaderboard", dir, hasWrangler: true };
  }

  test("deploys as ever beside a config that needs no rank worker", async () => {
    const workers = [await app("api"), await scores()];
    expect(await run({ api: [LIVE] }, { workers })).toEqual({ workers: [], problems: [] });
  });

  test.each([false, true])("is never deployed over by a rank worker the config needs (dry run: %s)", async (dryRun) => {
    const workers = [await app("api"), await scores()];
    const report = await run({ api: [RETAINING] }, { workers, dryRun });
    expect(report.workers).toEqual([
      {
        capability: "leaderboard",
        worker: SCRIPT,
        outcome: "failed",
        reason: `apps/leaderboard deploys as ${SCRIPT}, the name leaderboard's own Worker takes. Rename it with pithy worker rename --from leaderboard --to leaderboard-api --force, then deploy again. --force renames a Worker that is already deployed: it ships as a new script, and leaderboard's own Worker replaces the old one.`,
      },
    ]);
    expect(kitDeployFailed(report)).toBe(true);
    expect(deployed).toEqual([]);
  });

  test("whose script name the adopter chose is told to change the name, which a rename would keep", async () => {
    const dir = join(projectDir, "apps", "scores");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "wrangler.jsonc"), JSON.stringify({ name: "scores", env: { prod: { name: SCRIPT } } }));
    const workers = [await app("api"), { name: "scores", dir, hasWrangler: true }];
    const report = await run({ api: [RETAINING] }, { workers });
    expect(report.workers[0]?.reason).toBe(
      `apps/scores deploys as ${SCRIPT}, the name leaderboard's own Worker takes. Change env.prod.name in apps/scores/wrangler.jsonc, then deploy again. If it is already deployed, it ships as a new script, and leaderboard's own Worker replaces the old one.`,
    );
  });

  test("is not deleted once it is renamed or removed, though its old script holds the rank worker's name", async () => {
    const vars = { [DEPLOY_STAMP_VAR]: "0123456789abcdef0123456789abcdef" };
    const cf = fakeLeftoverAccount({ others: { [SCRIPT]: vars } });
    expect(await run({ api: [LIVE] }, { leftoverAccount: cf.on })).toEqual({ workers: [], problems: [] });
    expect(cf.deleted).toEqual([]);
  });

  test("on a feature, collides only with a rank worker the feature deploys", async () => {
    const feature = { project: "acme", issue: "12", slug: "scores" };
    const workers = [await app("api"), await scores()];
    const mail = { name: "email", requiredBindings: [] } as unknown as Capability;
    const options = { env: "feature", feature, workers, featureOwned: async () => ({ d1: new Map(), kv: new Map() }) };
    expect((await run({ api: [LIVE, mail] }, options)).problems).toEqual([]);
    expect((await run({ api: [RETAINING] }, options)).problems.join(" ")).toContain("Rename apps/leaderboard.");
  });
});

describe("two Workers sharing the database", () => {
  const WEEKLY = { key: "weekly", direction: "desc", window: "0 0 * * 1" } as const;
  const shared = async () => [await app("api"), await app("web")];

  test("one rank worker holds both board sets, and names every rule", async () => {
    const web = leaderboard({ boards: [{ ...WEEKLY, retain: 3 }], rank: { materialize: "*/15 * * * *" } });
    const report = await run({ api: [RETAINING], web: [web] }, { workers: await shared() });
    expect(report.workers.map((row) => [row.worker, row.outcome, row.prunes])).toEqual([
      [SCRIPT, "deployed", ["daily-points keeps 7 windows", "level/:levelId keeps 90 days", "weekly keeps 3 windows"]],
    ]);
    const config = JSON.parse(deployed[0]?.vars?.LEADERBOARD_CONFIG as string);
    expect(config.boards.map((board: { key: string }) => board.key)).toEqual(["daily-points", "weekly"]);
    expect(deployed[0]?.triggers?.crons).toEqual(["*/15 * * * *"]);
  });

  test("a board one prunes and the other keeps is refused, and nothing ships", async () => {
    const report = await run({ api: [LIVE], web: [RETAINING] }, { workers: await shared() });
    expect(report.workers).toEqual([
      expect.objectContaining({ outcome: "failed", reason: expect.stringContaining("daily-points") }),
    ]);
    expect(deployed).toEqual([]);
  });
});

describe("a Worker that changed who owns its database", () => {
  test("leaves no shared rank worker behind once every Worker owns its own", async () => {
    const cf = fakeLeftoverAccount(LEFT);
    const workers = [await app("api", "db-own", { ownBindings: ["DB"] })];
    const report = await run({ api: [RETAINING] }, { workers, leftoverAccount: cf.on });
    expect(report.workers.map((row) => [row.worker, row.outcome])).toEqual([
      ["acme-prod-api---leaderboard", "deployed"],
      [SCRIPT, "deleted"],
    ]);
  });

  test("leaves no rank worker of its own behind once it shares", async () => {
    const own = "acme-prod-api---leaderboard";
    const cf = fakeLeftoverAccount({ workers: [own], workflows: [{ name: `${own}-rank`, script_name: own }] });
    const report = await run({ api: [RETAINING] }, { leftoverAccount: cf.on });
    expect(report.workers.map((row) => [row.worker, row.outcome])).toEqual([
      [SCRIPT, "deployed"],
      [own, "deleted"],
    ]);
  });

  test("is not reported as unchecked on a run with no API credentials", async () => {
    const report = await run({ api: [RETAINING] }, { leftoverAccount: undefined });
    expect(report.workers.map((row) => row.worker)).toEqual([SCRIPT]);
  });
});

describe("a leaderboard whose config needs no rank worker", () => {
  test("deploys none and says nothing, when none is on the account", async () => {
    expect(await run({ api: [LIVE] })).toEqual({ workers: [], problems: [] });
    expect(await run({ api: [LIVE] }, { dryRun: true })).toEqual({ workers: [], problems: [], planned: [] });
    expect(deployed).toEqual([]);
  });

  test("deletes the one an earlier config deployed, says so, and the next run changes nothing", async () => {
    const cf = fakeLeftoverAccount(LEFT);
    const report = await run({ api: [LIVE] }, { leftoverAccount: cf.on });
    expect(report.workers.map(summarizeKitDeploy)).toEqual([
      `${SCRIPT}: deleted. The config no longer needs it. Its Workflow goes with it: ${WORKFLOW}.`,
    ]);
    expect(cf.deleted).toEqual([`workflow ${WORKFLOW}`, `worker ${SCRIPT}`]);
    expect(kitDeployFailed(report)).toBe(false);

    expect(await run({ api: [LIVE] }, { leftoverAccount: cf.on })).toEqual({ workers: [], problems: [] });
    expect(cf.deleted).toHaveLength(2);
  });

  test.each([true, false])("knows the one a real deploy uploaded (recording its stamp: %s)", async (stamps) => {
    await run({ api: [RETAINING] }, stamps ? {} : { writeVar: undefined });
    const cf = fakeLeftoverAccount({ others: { [SCRIPT]: live.get(SCRIPT) ?? {} } });
    const report = await run({ api: [LIVE] }, { leftoverAccount: cf.on });
    expect(report.workers.map((row) => [row.worker, row.outcome])).toEqual([[SCRIPT, "deleted"]]);
  });

  test("a dry run lists the deletion as one, and deletes nothing", async () => {
    const cf = fakeLeftoverAccount(LEFT);
    const report = await run({ api: [LIVE] }, { leftoverAccount: cf.on, dryRun: true });
    expect(report.workers).toEqual([]);
    expect(report.planned).toEqual([]);
    expect(report.deletions?.map(summarizePlannedKitDeletion)).toEqual([
      `${SCRIPT}: would delete. The config no longer needs it. Its Workflow goes with it: ${WORKFLOW}.`,
    ]);
    expect(cf.deleted).toEqual([]);
  });

  test("an account that does not answer fails the command, and deletes nothing", async () => {
    const cf = fakeLeftoverAccount(LEFT, { getWorkerVars: new InternalError({ message: "No answer." }) });
    const report = await run({ api: [LIVE] }, { leftoverAccount: cf.on });
    expect(report.workers.map((row) => [row.worker, row.outcome])).toEqual([
      [SCRIPT, "failed"],
      ["acme-prod-api---leaderboard", "failed"],
    ]);
    expect(kitDeployFailed(report)).toBe(true);
    expect(cf.deleted).toEqual([]);
  });

  test("a deletion that fails fails the command", async () => {
    const cf = fakeLeftoverAccount(LEFT, { deleteWorker: new InternalError({ message: "Refused." }) });
    const report = await run({ api: [LIVE] }, { leftoverAccount: cf.on });
    expect(report.workers).toEqual([expect.objectContaining({ worker: SCRIPT, outcome: "failed" })]);
    expect(kitDeployFailed(report)).toBe(true);
  });

  test("deletes only this environment's, and an owner's own beside a shared one still needed", async () => {
    const own = "acme-prod-two---leaderboard";
    const cf = fakeLeftoverAccount({
      workers: [SCRIPT, own, "acme-staging-two---leaderboard"],
      workflows: [
        { name: WORKFLOW, script_name: SCRIPT },
        { name: `${own}-rank`, script_name: own },
      ],
    });
    const workers = [await app("api"), await app("two", "db-two", { ownBindings: ["DB"] })];
    const report = await run({ api: [RETAINING], two: [LIVE] }, { workers, leftoverAccount: cf.on });
    expect(report.workers.map((row) => [row.worker, row.outcome])).toEqual([
      [SCRIPT, "deployed"],
      [own, "deleted"],
    ]);
    expect(cf.deleted).toEqual([`workflow ${own}-rank`, `worker ${own}`]);
  });

  test("is kept while another Worker sharing the database needs it, or a config cannot be read", async () => {
    const cf = fakeLeftoverAccount(LEFT);
    const workers = [await app("api"), await app("web")];
    const other = leaderboard({ boards: [{ ...DAILY, key: "other", retain: 7 }] });
    const shared = await run({ api: [LIVE], web: [other] }, { workers, leftoverAccount: cf.on });
    expect(shared.workers.map((row) => [row.worker, row.outcome])).toEqual([[SCRIPT, "deployed"]]);

    const unread = await run(
      {},
      {
        workers,
        leftoverAccount: cf.on,
        capabilitiesFor: async (dir) => {
          if (dir.endsWith("web")) throw new InternalError({ message: "Could not load pithy.config.ts." });
          return [LIVE];
        },
      },
    );
    expect(unread.workers).toEqual([]);
    expect(unread.problems).not.toEqual([]);
    expect(cf.deleted).toEqual([]);
  });

  test("a capability that does not say whether it needs one is neither deployed nor deleted", async () => {
    const cf = fakeLeftoverAccount(LEFT);
    const older = { name: "leaderboard", requiredBindings: [] } as Capability;
    expect(await run({ api: [older] }, { leftoverAccount: cf.on })).toEqual({ workers: [], problems: [] });
    expect(cf.deleted).toEqual([]);
  });

  test("nothing is looked for once leaderboard itself leaves the config", async () => {
    const cf = fakeLeftoverAccount(LEFT);
    expect(await run({ api: [] }, { leftoverAccount: cf.on })).toEqual({ workers: [], problems: [] });
    expect(cf.deleted).toEqual([]);
  });

  test("never deletes an app Worker deployed under the same name", async () => {
    const cf = fakeLeftoverAccount(LEFT);
    const dir = join(projectDir, "apps", "scores");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "wrangler.jsonc"), JSON.stringify({ name: "scores", env: { prod: { name: SCRIPT } } }));
    const workers = [await app("api"), { name: "scores", dir, hasWrangler: true }];
    expect(await run({ api: [LIVE] }, { workers, leftoverAccount: cf.on })).toEqual({ workers: [], problems: [] });
    expect(cf.deleted).toEqual([]);
  });

  test("with no API credentials it says the leftover was not checked, and does not fail", async () => {
    const report = await run({ api: [LIVE] }, { leftoverAccount: undefined });
    expect(report.workers).toEqual([
      expect.objectContaining({
        worker: SCRIPT,
        outcome: "skipped",
        reason: expect.stringContaining("was not checked"),
      }),
    ]);
    expect(kitDeployFailed(report)).toBe(false);
  });
});

describe("a feature's rank worker", () => {
  const feature = { project: "acme", issue: "12", slug: "scores" };

  test("is the feature's own when its config stops needing one, and the only one deleted", async () => {
    const own = "acme-f12-scores--leaderboard";
    const cf = fakeLeftoverAccount({
      workers: [SCRIPT, own],
      workflows: [{ name: `${own}-rank`, script_name: own }],
    });
    const report = await run({ api: [LIVE] }, { env: "feature", feature, leftoverAccount: cf.on });
    expect(report.workers.map((row) => [row.worker, row.outcome])).toEqual([[own, "deleted"]]);
    expect(cf.deleted).toEqual([`workflow ${own}-rank`, `worker ${own}`]);
  });
});
