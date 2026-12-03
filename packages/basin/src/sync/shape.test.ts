// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { BasinError } from "../error";
import { defineTable, type Table } from "../table/define";
import { version } from "../testing/exampleTables";
import type { TableVersion } from "../versions/manifest";
import { assertShape, shapeChanges } from "./shape";

const base = {
  id: z.string().describe("The event."),
  occurredAt: z.date().describe("When."),
};
const table = (shape: z.ZodRawShape) =>
  defineTable({ name: "events", namespace: "app", schema: z.object(shape), timeField: "occurredAt" });
const minted = (from: Table): TableVersion => ({
  ...version("events__aaaaaaaa", from.fields),
  stream: "stable",
  ...(from.discriminator === undefined
    ? {}
    : {
        variants: {
          column: from.discriminator.column,
          required: Object.fromEntries(from.discriminator.variants.map((v) => [v.value, [...v.required]])),
        },
      }),
});

describe("shapeChanges", () => {
  it("allows a nullable field added, a field removed, and a field relaxed", () => {
    const earlier = minted(table({ ...base, page: z.string().describe("Page.") }));
    expect(shapeChanges(earlier, table({ ...base, mode: z.string().nullable().describe("Mode.") }))).toEqual([]);
    expect(shapeChanges(earlier, table({ ...base, page: z.string().nullable().describe("Page.") }))).toEqual([]);
  });

  it("names a required field added, and a field made required", () => {
    const earlier = minted(table({ ...base, page: z.string().nullable().describe("Page.") }));
    expect(
      shapeChanges(
        earlier,
        table({ ...base, page: z.string().describe("Page."), utmSource: z.string().describe("Source.") }),
      ),
    ).toEqual(["makes the field page required", "adds the required field utmSource"]);
  });

  it("names a type change on a field that stays required, whose new guard would drop an old writer's value", () => {
    const earlier = minted(table({ ...base, code: z.string().describe("Code.") }));
    expect(shapeChanges(earlier, table({ ...base, code: z.int().describe("Code.") }))).toEqual([
      "changes the type of the required field code",
    ]);
    expect(shapeChanges(earlier, table({ ...base, code: z.int().nullable().describe("Code.") }))).toEqual([]);
    expect(
      shapeChanges(
        minted(table({ ...base, geo: z.object({ zip: z.string().describe("Zip.") }).describe("Geo.") })),
        table({ ...base, geo: z.object({ zip: z.int().describe("Zip.") }).describe("Geo.") }),
      ),
    ).toEqual(["changes the type of the required field geo.zip"]);
  });

  it("follows a struct into its fields", () => {
    const earlier = minted(
      table({ ...base, geo: z.object({ city: z.string().nullable().describe("City.") }).describe("Geo.") }),
    );
    expect(
      shapeChanges(earlier, table({ ...base, geo: z.object({ city: z.string().describe("City.") }).describe("Geo.") })),
    ).toEqual(["makes the field geo.city required"]);
  });

  it("holds an existing variant to its own required fields, and lets a new variant require what it likes", () => {
    const union = (click: z.ZodRawShape, extra: z.ZodObject[] = []) =>
      defineTable({
        name: "events",
        namespace: "app",
        timeField: "occurredAt",
        schema: z.discriminatedUnion("kind", [
          z.object({ ...base, kind: z.literal("view").describe("A view."), page: z.string().describe("Page.") }),
          z.object({ ...base, kind: z.literal("click").describe("A click."), ...click }),
          ...extra,
        ]),
      });
    const earlier = minted(union({ element: z.string().nullable().describe("Element.") }));
    expect(
      shapeChanges(
        earlier,
        union({ element: z.string().describe("Element.") }, [
          z.object({
            ...base,
            kind: z.literal("download").describe("A download."),
            file: z.string().describe("File."),
          }),
        ]),
      ),
    ).toEqual(["makes the field element required in the click variant"]);
    expect(
      shapeChanges(earlier, union({ element: z.string().nullable().describe("E."), x: z.string().describe("X.") })),
    ).toEqual(["adds the required field x to the click variant"]);
    const required = minted(union({ element: z.string().describe("Element.") }));
    expect(shapeChanges(required, union({ element: z.int().describe("Element.") }))).toEqual([
      "changes the type of the field element required in the click variant",
    ]);
  });

  it("refuses with a message naming the field and the nullable fix", () => {
    const earlier = minted(table(base));
    expect(() => assertShape(earlier, table({ ...base, page: z.string().describe("Page.") }))).toThrow(BasinError);
    expect(() => assertShape(earlier, table({ ...base, page: z.string().describe("Page.") }))).toThrow(
      /events: this version adds the required field page\. .*Add the field as \.nullable\(\)/,
    );
    expect(() => assertShape(earlier, table(base))).not.toThrow();
  });

  it("the README states the union rule the checks above enforce", () => {
    // Tightening a field in a variant that already existed is refused, as the union test shows; only relaxing it, or
    // tightening it inside a brand-new variant, mints a version. A README sentence that reads tightening as allowed
    // sends an adopter to a sync that refuses.
    const readme = readFileSync(join(import.meta.dirname, "..", "..", "README.md"), "utf8");
    const rules = readme.slice(readme.indexOf("### The shape rules"), readme.indexOf("### Tables made before"));
    const union = rules.split("\n").find((line) => line.includes("In a union")) ?? "";
    const sentences = union.split(/(?<=\.) /).filter((sentence) => sentence.includes("mints"));
    expect(sentences.length).toBeGreaterThan(0);
    expect(sentences.filter((sentence) => /tighten/.test(sentence) && !/new variant/.test(sentence))).toEqual([]);
    expect(union).toMatch(/variant that already existed[^.]*refuse/);
  });
});
