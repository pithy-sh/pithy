// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineCapability } from "@pithy-sh/core/src/capability/capability";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { maxFeatureSlug } from "@pithy-sh/core/src/naming/feature";
import { MAX_PROJECT_NAME } from "@pithy-sh/core/src/naming/resource";
import { email } from "@pithy-sh/email/src/capability";
import { leaderboard } from "@pithy-sh/leaderboard/src/capability";
import { media } from "@pithy-sh/media/src/capability";
import { secrets } from "@pithy-sh/secrets/src/capability";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { z } from "zod";
import type { ResourceProvisioners } from "../provision/resources";
import { provisionFeature } from "./provision";
import { featureNameShapes } from "./slugBudget";

/**
 * **A branch whose slug cannot fit is refused, with the project's maximum.**
 *
 * A name fitted with a hash is a slug a sibling can have: a long project with long same-issue slugs would compose
 * one D1 name for two branches. Nothing is fitted, so the slug has to fit every name the feature composes, and the
 * refusal comes before anything is created.
 */

const CAPABILITIES = [
  email({ fromAddress: "hello@replay.example", fromName: "Replay", baseUrl: "https://replay.example" }),
  media({}),
  secrets({ registry: {} }),
];

const WORKERS = [{ app: "api", script: "replay-api" }];

describe("featureNameShapes", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-slug-budget-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test("reads every family the composed capabilities name, and the tightest sets the maximum", async () => {
    const head = { project: "replay", issue: "643" };
    const shapes = await featureNameShapes({ head, capabilities: CAPABILITIES, workers: WORKERS, projectDir: dir });
    const things = shapes.map((shape) => shape.thing);
    // A resource the email capability declares, the app Worker, a kit host, a Workflow it hosts, and the key.
    expect(things).toContain("email-suppressions-d1");
    expect(things).toContain("api");
    expect(things).toContain("payments");
    expect(things).toContain("media-audio-transcribe");
    expect(things).toContain("secrets-encryption-keys");
    // `replay-f643-` is 12; `--media-audio-transcribe` is 24; a Workflow stops at 64: 28.
    expect(maxFeatureSlug(head, shapes)).toBe(28);
  });

  test("reads the owned shape only for a project that declares ownBindings", async () => {
    const head = { project: "replay", issue: "643" };
    const db = defineCapability({ name: "app", requiredBindings: [{ type: "d1", name: "DB" }] });
    const without = await featureNameShapes({ head, capabilities: [db], workers: WORKERS, projectDir: dir });
    const owning = await featureNameShapes({
      head,
      capabilities: [db],
      workers: WORKERS,
      owned: [{ app: "collaboration-gateway", binding: "DB", kind: "d1" }],
      projectDir: dir,
    });
    expect(without.map((shape) => shape.thing)).not.toContain("collaboration-gateway---db-d1");
    expect(owning.map((shape) => shape.thing)).toContain("collaboration-gateway---db-d1");
    // `replay-f643-` and `--` are 14, the owned thing 29, R2 stops at 63: 20.
    expect(maxFeatureSlug(head, owning)).toBe(20);
    expect(maxFeatureSlug(head, without)).toBeGreaterThan(20);
  });

  test("reads an owner's own kit host and its Workflows, which carry the owner and are longer", async () => {
    const head = { project: "replay", issue: "958" };
    const mail = email({ fromAddress: "hello@replay.example", fromName: "Replay", baseUrl: "https://replay.example" });
    const owner = { dir: join(dir, "apps", "marketing-frontend"), ownBindings: ["DB"], capabilities: [mail] };
    const shapes = await featureNameShapes({
      head,
      capabilities: [mail],
      workers: WORKERS,
      hostOwners: [owner],
      projectDir: dir,
    });
    const things = shapes.map((shape) => shape.thing);
    expect(things).toContain("marketing-frontend---email");
    expect(things).toContain("marketing-frontend---email-schedule");
    // `replay-f958-` is 12; `--marketing-frontend---email-schedule` is 37; a Workflow stops at 64: 15.
    expect(maxFeatureSlug(head, shapes)).toBe(15);
  });

  test("counts the rank Workflow, which only leaderboard's host declares", async () => {
    const ranked = leaderboard({ boards: [{ key: "b1", direction: "desc" }] });
    const shapes = await featureNameShapes({
      head: { project: "replay", issue: "958" },
      capabilities: [ranked],
      workers: WORKERS,
      hostOwners: [{ dir: join(dir, "apps", "two"), ownBindings: ["DB"], capabilities: [ranked] }],
      projectDir: dir,
    });
    const things = shapes.map((shape) => shape.thing);
    expect(things).toContain("leaderboard-rank");
    expect(things).toContain("two---leaderboard-rank");
  });

  /**
   * **The app's own Workflows are names this feature composes too.**
   *
   * The app owns no kit host — its classes are in its own Worker — and its Workflow names are account-wide all the
   * same. A slug that fitted every kit name and not the app's would be refused by `composeFeatureName` at provision
   * time, after the resources it had already created.
   */
  test("counts a Workflow the app's own capability declares", async () => {
    const head = { project: "replay", issue: "650" };
    const app = defineCapability({
      name: "dashboard",
      requiredBindings: [],
      workflows: { "key-rotation": { binding: "KEY_ROTATION", params: z.object({}), className: "Rotate" } },
    });
    // The app alone, so the number below is the app's and not a kit capability's: with `media` composed the
    // two tails are the same length and a tie would prove nothing about which one was read.
    const shapes = await featureNameShapes({ head, capabilities: [app], workers: WORKERS, projectDir: dir });
    expect(shapes.map((shape) => shape.thing)).toContain("dashboard-key-rotation");
    // `replay-f650-` is 12; `--dashboard-key-rotation` is 24; a Workflow stops at 64: 28. Every other shape
    // this branch composes — its Worker, every registry host — leaves more, so the app's job sets the maximum.
    expect(maxFeatureSlug(head, shapes)).toBe(28);
  });

  test("reads the feature's Artifacts namespace where a capability binds one, and moves no budget", async () => {
    const head = { project: "replay", issue: "673" };
    const binds = defineCapability({ name: "app", requiredBindings: [{ type: "artifacts", name: "ARTIFACTS" }] });
    const shapes = await featureNameShapes({ head, capabilities: [binds], workers: WORKERS, projectDir: dir });
    expect(shapes).toContainEqual({ label: "an Artifacts namespace name", limit: 63, thing: "artifacts" });
    const without = await featureNameShapes({ head, capabilities: CAPABILITIES, workers: WORKERS, projectDir: dir });
    expect(without.map((shape) => shape.thing)).not.toContain("artifacts");
    expect(maxFeatureSlug(head, [...without, ...shapes])).toBe(maxFeatureSlug(head, without));
  });

  /** The reviewer's case, as the gate sees it: at the longest project and a six-digit issue, five characters. */
  test("gives the longest project and a six-digit issue a small budget, and a name for it", async () => {
    const head = { project: "p".repeat(MAX_PROJECT_NAME), issue: "123456" };
    const shapes = await featureNameShapes({ head, capabilities: CAPABILITIES, workers: WORKERS, projectDir: dir });
    expect(maxFeatureSlug(head, shapes)).toBe(5);
  });
});

describe("provisionFeature refuses a slug that does not fit, before anything is created", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-slug-budget-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  function run(slug: string, created: string[]) {
    const recording = {
      find: async () => null,
      create: async (name: string) => {
        created.push(name);
        return { id: name };
      },
      delete: async () => {},
    };
    return provisionFeature({
      projectDir: dir,
      capabilities: CAPABILITIES,
      identity: { project: "p".repeat(MAX_PROJECT_NAME), issue: "123456", slug },
      provisioners: { d1: recording, kv: recording, r2: recording } as unknown as ResourceProvisioners,
      administersItself: false,
      resolveWorkers: async () => [],
      migrate: async () => {},
      seed: async () => {},
    });
  }

  /** The reviewer's two slugs, which composed one database between them. */
  test.each(["add-search-import", "add-media-webhook"])("refuses %s, naming the maximum", async (slug) => {
    const created: string[] = [];
    const refusal = await run(slug, created).catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(PithyError);
    expect((refusal as PithyError).message).toBe(
      `Slug "${slug}" is ${slug.length} characters. Feature slugs in ${"p".repeat(MAX_PROJECT_NAME)} stop at 5 characters at issue 123456.`,
    );
    expect(created).toEqual([]);
  });

  test("a slug at the maximum is not refused by it", async () => {
    const created: string[] = [];
    await run("abcde", created).catch(() => {});
    expect(created.length).toBeGreaterThan(0);
  });
});
