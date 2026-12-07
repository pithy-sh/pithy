// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { CatalogClientOptions } from "../catalog/client";
import { BasinError } from "../error";
import { sync } from "../sync/sync";
import { DAY, defineTable, HOUR, MINUTE } from "../table/define";
import { gameEvents, version } from "../testing/exampleTables";
import { fakeAccount } from "../testing/fakeAccount";
import { ACCOUNT, BUCKET } from "../testing/probe";
import { parseManifest } from "../versions/manifest";
import { main } from "./main";

const env = { CLOUDFLARE_ACCOUNT_ID: ACCOUNT, CLOUDFLARE_API_TOKEN: "edit-token" };

async function harness() {
  const dir = await mkdtemp(join(tmpdir(), "basin-bin-"));
  const account = fakeAccount();
  const out: string[] = [];
  const err: string[] = [];
  const io = {
    env,
    cwd: dir,
    out: (line: string) => void out.push(line),
    err: (line: string) => void err.push(line),
    load: async () => ({ gameEvents, notATable: 7 }),
    sync: (options: Parameters<typeof sync>[0]) => sync({ ...options, fetch: account.fetch }),
  };
  return { dir, account, out, err, io };
}

const ARGS = [
  "sync",
  "--tables",
  "./tables.ts",
  "--versions",
  "basin.versions.json",
  "--bucket",
  BUCKET,
  "--prefix",
  "shop_prod",
];

describe("basin sync", () => {
  it("syncs every exported table, writes the manifest, and says what it did", async () => {
    const { dir, out, io, account } = await harness();
    expect(await main(ARGS, io)).toBe(0);
    const manifest = parseManifest(JSON.parse(await readFile(join(dir, "basin.versions.json"), "utf8")));
    expect(manifest.tables.gameEvents?.versions).toHaveLength(1);
    expect(out[0]).toBe("Created stream shop_prod_analytics_game_events_stream.");
    expect(out).toContainEqual(expect.stringMatching(/^Sent a marker row to create game_events__[0-9a-f]{8}\.$/));
    expect(out.at(-1)).toBe("Done.");
    expect(account.streams.size).toBe(1);
  });

  it("reads the manifest it wrote, and a second run does nothing", async () => {
    const { out, io } = await harness();
    await main(ARGS, io);
    out.length = 0;
    expect(await main(ARGS, io)).toBe(0);
    expect(out).toEqual(["Nothing to do."]);
  });

  it("prints one JSON line with --json", async () => {
    const { out, io } = await harness();
    expect(await main([...ARGS, "--json"], io)).toBe(0);
    const line = JSON.parse(out[0] as string) as { ok: boolean; actions: unknown[] };
    expect(out).toHaveLength(1);
    expect(line.ok).toBe(true);
    expect(line.actions).toHaveLength(5);
  });

  it("names what is missing and exits 2", async () => {
    const { err, io } = await harness();
    expect(await main(["sync", "--tables", "x.ts"], { ...io, env: {} })).toBe(2);
    expect(err[0]).toMatch(/^Missing --versions, --bucket, --prefix, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN\./);
  });

  it("exits 1 with the reason when the module exports no table", async () => {
    const { err, io } = await harness();
    expect(await main(ARGS, { ...io, load: async () => ({}) })).toBe(1);
    expect(err[0]).toBe("./tables.ts exports no table. Export what defineTable() returns.");
  });

  it("prints the refusal of a sink token that is not an active API token, and creates nothing", async () => {
    const { err, io, account } = await harness();
    const invalid = {
      status: 401,
      json: { success: false, errors: [{ code: 1000, message: "Invalid API Token" }], messages: [], result: null },
    };
    account.on(
      { method: "GET", url: `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/tokens/verify`, reply: invalid },
      { method: "GET", url: "https://api.cloudflare.com/client/v4/user/tokens/verify", reply: invalid },
    );
    expect(await main(ARGS, io)).toBe(1);
    expect(err).toEqual([
      "The sink token is not an active API token. A sink keeps the token it was created with for life, so it must be an API token that never expires. An OAuth login, such as Wrangler's, is not one.",
    ]);
    expect(account.writes()).toEqual([]);
  });

  it("passes each --repair name through to sync, and prints what the repair did", async () => {
    const { out, io } = await harness();
    await main(ARGS, io);
    const seen: (readonly string[] | undefined)[] = [];
    out.length = 0;
    const repairing = {
      ...io,
      sync: (options: Parameters<typeof sync>[0]) => {
        seen.push(options.repair);
        return io.sync({ ...options, repair: options.repair?.filter((name) => name === "gameEvents") });
      },
    };
    expect(await main([...ARGS, "--repair", "gameEvents", "--repair", "sessions"], repairing)).toBe(0);
    expect(seen).toEqual([["gameEvents", "sessions"]]);
    expect(out).toContainEqual(
      expect.stringMatching(/^Deleted pipeline shop_prod_analytics_game_events__[0-9a-f]{8}_pipeline\.$/),
    );
    expect(out).toContainEqual(expect.stringMatching(/^Repaired version game_events__[0-9a-f]{8}\.$/));
  });

  it("passes no repair when the flag is absent", async () => {
    const { io } = await harness();
    const seen: unknown[] = [];
    await main(ARGS, {
      ...io,
      sync: (options: Parameters<typeof sync>[0]) => {
        seen.push(options.repair);
        return io.sync(options);
      },
    });
    expect(seen).toEqual([undefined]);
  });

  it("lists --repair in --help", async () => {
    const { out, io } = await harness();
    expect(await main(["--help"], io)).toBe(0);
    expect(out[0]).toMatch(/--repair <table>/);
    out.length = 0;
    expect(await main(["sync", "--help"], io)).toBe(0);
    expect(out[0]).toMatch(/--repair <table>/);
  });

  it("refuses an unknown command, and a second positional", async () => {
    const { err, io } = await harness();
    expect(await main(["nope"], io)).toBe(2);
    expect(await main([...ARGS, "extra"], io)).toBe(2);
    expect(err).toHaveLength(2);
  });

  it("refuses a manifest file that does not validate", async () => {
    const { dir, err, io } = await harness();
    await writeFile(join(dir, "basin.versions.json"), JSON.stringify({ format: 9 }));
    expect(await main(ARGS, io)).toBe(1);
    expect(err[0]).toContain("The version manifest is not valid");
  });
});

describe("basin health", () => {
  const NOW = new Date("2026-12-02T12:00:00.000Z");
  const orders = defineTable({
    name: "orders",
    namespace: "shop",
    schema: z.object({ id: z.string().describe("The order."), at: z.date().describe("When.") }).describe("An order."),
    timeField: "at",
    staleAfter: "2h",
  });
  const audits = defineTable({
    name: "audits",
    namespace: "shop",
    schema: z.object({ id: z.string().describe("The audit."), at: z.date().describe("When.") }).describe("An audit."),
    timeField: "at",
  });
  const versions = {
    format: 1,
    tables: {
      orders: { namespace: "shop", versions: [version("orders__00000001", orders.fields)] },
      audits: { namespace: "shop", versions: [version("audits__00000001", audits.fields)] },
    },
  };
  const append = (msAgo: number) => [
    { "snapshot-id": 1, "timestamp-ms": NOW.getTime() - msAgo, summary: { operation: "append" } },
  ];

  async function healthHarness(tables: Record<string, ReturnType<typeof append> | undefined>) {
    const { dir, out, err, io } = await harness();
    await writeFile(join(dir, "basin.versions.json"), JSON.stringify(versions));
    const readers: CatalogClientOptions[] = [];
    const healthIo = {
      ...io,
      load: async () => ({ orders, audits }),
      now: () => NOW,
      snapshots: (options: CatalogClientOptions) => {
        readers.push(options);
        return { snapshots: async (_namespace: string, table: string) => tables[table] };
      },
    };
    return { dir, out, err, io: healthIo, readers };
  }

  const HEALTH = ["health", "--tables", "./tables.ts", "--versions", "basin.versions.json", "--bucket", BUCKET];

  it("prints every table with its last sink commit and age, and exits 0 when none is stale", async () => {
    const { out, io, readers } = await healthHarness({ orders__00000001: append(HOUR), audits__00000001: undefined });
    expect(await main(HEALTH, io)).toBe(0);
    expect(out).toEqual([
      "Table   Last sink commit          Age  Stale after  State",
      "orders  2026-12-02T11:00:00.000Z  1h   2h           fresh",
      "audits  -                         -    -            no table yet",
      "Nothing stale.",
    ]);
    expect(readers).toEqual([{ accountId: ACCOUNT, bucket: BUCKET, token: "edit-token" }]);
  });

  it("exits 1 and names each stale table when one with a staleAfter is past it", async () => {
    const { out, io } = await healthHarness({ orders__00000001: append(3 * HOUR), audits__00000001: append(30 * DAY) });
    expect(await main(HEALTH, io)).toBe(1);
    expect(out.slice(1)).toEqual([
      "orders  2026-12-02T09:00:00.000Z  3h   2h           stale",
      "audits  2026-11-02T12:00:00.000Z  30d  -            fresh",
      "Stale: orders.",
    ]);
  });

  it("says when a table has had no sink commit yet", async () => {
    const { out, io } = await healthHarness({ orders__00000001: [], audits__00000001: append(MINUTE) });
    expect(await main(HEALTH, io)).toBe(0);
    expect(out[1]).toBe("orders  -                         -    2h           no sink commit yet");
  });

  it("bounds a table whose sink appends were expired by its oldest snapshot, and flags it past staleAfter", async () => {
    const replace = (msAgo: number) => [
      { "snapshot-id": 2, "timestamp-ms": NOW.getTime() - msAgo, summary: { operation: "replace" } },
    ];
    const { out, io } = await healthHarness({ orders__00000001: replace(DAY), audits__00000001: replace(HOUR) });
    expect(await main(HEALTH, io)).toBe(1);
    expect(out).toEqual([
      "Table   Last sink commit                 Age  Stale after  State",
      "orders  before 2026-12-01T12:00:00.000Z  1d+  2h           stale",
      "audits  before 2026-12-02T11:00:00.000Z  1h+  -            no sink commit left",
      "Stale: orders.",
    ]);
  });

  it("prints ok: false with the error's kind and message under --json when a read fails, and exits 1", async () => {
    const { out, io } = await healthHarness({});
    const forbidden = new BasinError("auth", "Load shop.orders__00000001 was refused: 403.");
    const failing = {
      ...io,
      snapshots: () => ({
        snapshots: async () => {
          throw forbidden;
        },
      }),
    };
    expect(await main([...HEALTH, "--json"], failing)).toBe(1);
    expect(out).toHaveLength(1);
    expect(JSON.parse(out[0] as string)).toEqual({
      ok: false,
      error: { kind: "auth", message: forbidden.message },
    });
  });

  it("prints a failed read's message on stderr without --json, and exits 1", async () => {
    const { out, err, io } = await healthHarness({});
    const failing = {
      ...io,
      snapshots: () => ({
        snapshots: async () => {
          throw new BasinError("auth", "Load shop.orders__00000001 was refused: 403.");
        },
      }),
    };
    expect(await main(HEALTH, failing)).toBe(1);
    expect(err[0]).toBe("Load shop.orders__00000001 was refused: 403.");
    expect(out).toEqual([]);
  });

  it("prints one JSON line with --json, and exits as the text run does", async () => {
    const { out, io } = await healthHarness({ orders__00000001: append(3 * HOUR), audits__00000001: undefined });
    expect(await main([...HEALTH, "--json"], io)).toBe(1);
    expect(out).toHaveLength(1);
    expect(JSON.parse(out[0] as string)).toEqual({
      ok: true,
      stale: ["orders"],
      tables: [
        {
          name: "orders",
          namespace: "shop",
          tableName: "orders__00000001",
          state: "stale",
          lastAppendAt: "2026-12-02T09:00:00.000Z",
          ageMs: 3 * HOUR,
          staleAfterMs: 2 * HOUR,
          stale: true,
        },
        { name: "audits", namespace: "shop", tableName: "audits__00000001", state: "no-table", stale: false },
      ],
    });
  });

  it("reads with BASIN_CATALOG_TOKEN when it is set", async () => {
    const { io, readers } = await healthHarness({});
    await main(HEALTH, { ...io, env: { ...env, BASIN_CATALOG_TOKEN: "catalog-token" } });
    expect(readers[0]?.token).toBe("catalog-token");
  });

  it("names what is missing and exits 2", async () => {
    const { err, io } = await healthHarness({});
    expect(await main(["health", "--tables", "x.ts"], { ...io, env: {} })).toBe(2);
    expect(err[0]).toMatch(/^Missing --versions, --bucket, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN\./);
  });

  it("refuses a manifest file that is not there, since sync writes it", async () => {
    const { err, io } = await healthHarness({});
    expect(await main([...HEALTH.slice(0, 4), "missing.json", ...HEALTH.slice(5)], io)).toBe(1);
    expect(err[0]).toBe("missing.json does not exist. Run basin sync first: it writes the manifest.");
  });

  it("is listed in --help, and answers its own", async () => {
    const { out, io } = await healthHarness({});
    expect(await main(["--help"], io)).toBe(0);
    expect(out[0]).toMatch(/^Usage: basin health /m);
    expect(out[0]).toMatch(/^Usage: basin sync /m);
    out.length = 0;
    expect(await main(["health", "--help"], io)).toBe(0);
    expect(out[0]).toMatch(/^Usage: basin health /);
    expect(out[0]).toMatch(/Exits 1 when a table with a staleAfter is stale/);
    expect(out[0]).toMatch(/Exits 0 when nothing is stale/);
    expect(out[0]).toMatch(/cannot be read: --json then prints ok: false/);
    expect(out[0]).toMatch(/Exits 2 on a missing or unknown flag, or a missing environment variable/);
  });
});
