// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { BasinError } from "../error";
import type { StreamField } from "../pipelines/client";
import { EMPTY_MANIFEST, parseManifest, schemaHash, versionTableName } from "./manifest";

const FIELDS: StreamField[] = [
  { name: "id", type: "string", required: true },
  { name: "ts", type: "timestamp", required: true },
];

describe("schemaHash", () => {
  it("is stable for the same schema, whatever order keys were written in", async () => {
    const reordered = FIELDS.map(
      (field) => ({ required: field.required, type: field.type, name: field.name }) as StreamField,
    );
    expect(await schemaHash(FIELDS)).toBe(await schemaHash(reordered));
    expect(await schemaHash(FIELDS)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("changes when a column, a type or nullability changes", async () => {
    const base = await schemaHash(FIELDS);
    expect(await schemaHash([...FIELDS, { name: "mode", type: "string", required: false }])).not.toBe(base);
    expect(await schemaHash([{ ...FIELDS[0], type: "int64" } as StreamField, FIELDS[1] as StreamField])).not.toBe(base);
    expect(await schemaHash([{ ...FIELDS[0], required: false } as StreamField, FIELDS[1] as StreamField])).not.toBe(
      base,
    );
  });
});

describe("versionTableName", () => {
  it("names the table with the first eight hex of the hash", () => {
    expect(versionTableName("page_views", "a3f19c2d00000000")).toBe("page_views__a3f19c2d");
  });
});

describe("parseManifest", () => {
  it("round-trips a manifest", () => {
    const manifest = {
      format: 1,
      tables: {
        pageViews: {
          namespace: "analytics",
          versions: [
            {
              schemaHash: "a".repeat(64),
              tableName: "page_views__aaaaaaaa",
              fields: FIELDS,
              streamName: null,
              streamId: null,
              endpoint: null,
              sinkId: null,
              pipelineId: null,
              createdAt: "2026-12-02T00:00:00.000Z",
            },
          ],
        },
      },
    };
    expect(parseManifest(JSON.parse(JSON.stringify(manifest)))).toEqual(manifest);
    expect(parseManifest(EMPTY_MANIFEST)).toEqual(EMPTY_MANIFEST);
  });

  it("refuses a manifest that does not validate", () => {
    expect(() => parseManifest({ format: 2, tables: {} })).toThrow(BasinError);
    expect(() => parseManifest({ format: 1, tables: { t: { namespace: "a", versions: [] } } })).toThrow(BasinError);
  });
});
