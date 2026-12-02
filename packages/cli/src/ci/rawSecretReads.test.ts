// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { existsSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { blankComments } from "@pithy-sh/core/src/text/comments";
import { describe, expect, test } from "vitest";
import { isShippedModule, sourceFiles } from "./sourceFiles";

/**
 * **Every secret is read through the one `secretsStore` reader, and this is the sweep that holds it.**
 *
 * A raw `env.SOME_TOKEN` read compiles, runs, and leaves the secret out of the registry: `pithy secrets` cannot list
 * it, a backend move does not reach it, and the grep for `secretsStore(` that finds every secret use misses it. So
 * every kit capability's shipped source is read for a secret-shaped binding name — one ending in TOKEN, SECRET,
 * SECRETS, KEY, KEYS, PASSWORD or CREDENTIALS — reached off an `env` object, by property, by quoted index, or by
 * destructuring. The two key sets the reader itself stands on are the exceptions, read by their resolvers.
 */

/** `packages/cli/src/ci` → `packages`. */
const PACKAGES = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** The bootstrap keys: the master key that decrypts the secrets D1, and the field keys `sealed` opens rows with. */
const BOOTSTRAP = new Set(["SECRETS_ENCRYPTION_KEYS", "PITHY_FIELD_KEYS"]);

const SECRET_NAME = "[A-Z][A-Z0-9_]*(?:TOKEN|SECRET|SECRETS|KEY|KEYS|PASSWORD|CREDENTIALS)";
const READS = [
  new RegExp(String.raw`\benv\??\.(${SECRET_NAME})\b`, "g"),
  new RegExp(String.raw`\benv\??\.?\[\s*["'\`](${SECRET_NAME})["'\`]\s*\]`, "g"),
  new RegExp(String.raw`\{[^}]*\b(${SECRET_NAME})\b[^}]*\}\s*=\s*(?:[a-zA-Z_.]*\.)?env\b`, "g"),
];

/** Every kit capability package: one with a `src/capability.ts`. */
function capabilityPackages(): string[] {
  return readdirSync(PACKAGES).filter((name) => existsSync(join(PACKAGES, name, "src", "capability.ts")));
}

/** Every raw secret-shaped read in `source`, comments aside. */
function rawSecretReads(source: string): string[] {
  const code = blankComments(source);
  return READS.flatMap((pattern) => [...code.matchAll(pattern)].map((match) => match[1] as string)).filter(
    (name) => !BOOTSTRAP.has(name),
  );
}

describe("rawSecretReads", () => {
  test("finds a property read, a quoted index and a destructure, and passes a registry read and a comment", () => {
    expect(rawSecretReads("const t = env.RUNTIME_CF_API_TOKEN;")).toEqual(["RUNTIME_CF_API_TOKEN"]);
    expect(rawSecretReads('const t = c.env["STRIPE_SECRET"];')).toEqual(["STRIPE_SECRET"]);
    expect(rawSecretReads("const { BASIN_TOKEN } = c.env;")).toEqual(["BASIN_TOKEN"]);
    expect(rawSecretReads("const t = (await secretsStore(env, r)).get(RUNTIME_TOKEN_SECRET);")).toEqual([]);
    expect(rawSecretReads("// env.RUNTIME_CF_API_TOKEN is never read raw")).toEqual([]);
    expect(rawSecretReads("const s = env.ENVIRONMENT; const k = env.SECRETS_ENCRYPTION_KEYS;")).toEqual([]);
  });
});

describe("no kit capability reads a secret off a raw env binding", () => {
  test("the sweep covers every capability package, lakehouse among them", () => {
    const packages = capabilityPackages();
    expect(packages).toContain("lakehouse");
    expect(packages.length).toBeGreaterThanOrEqual(20);
  });

  test("every secret-shaped read goes through the reader", () => {
    const found = capabilityPackages().flatMap((name) =>
      sourceFiles(join(PACKAGES, name, "src"), { keep: isShippedModule }).flatMap((file) =>
        rawSecretReads(file.text).map((secret) => `${relative(PACKAGES, file.path)}: env.${secret}`),
      ),
    );
    expect(found).toEqual([]);
  });
});
