// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, test } from "vitest";
import { z } from "zod";
import { ErrorPayload, KitErrorPayload, KitPublicErrorPayload, PublicErrorPayload, ValidationIssue } from "./payload";
import { kitErrorStatus } from "./payloadSchemas";
import { PithyError } from "./pithyError";

describe("ErrorPayload (the kit taxonomy)", () => {
  test("accepts a well-formed member and narrows on `code`", () => {
    const parsed = ErrorPayload.parse({
      code: "auth/forbidden",
      status: 403,
      message: "Forbidden.",
    });
    expect(parsed.code).toBe("auth/forbidden");
    expect(parsed.status).toBe(403);
  });

  test("rejects a code it does not define", () => {
    // `nope/unknown` is well-formed, so `ErrorPayload` accepts it through the adopter seam below.
    // The kit union is the one that stays closed.
    expect(() => KitErrorPayload.parse({ code: "nope/unknown", status: 400, message: "x" })).toThrow();
  });

  test("rejects a status that does not match its code", () => {
    expect(() => ErrorPayload.parse({ code: "auth/forbidden", status: 401, message: "x" })).toThrow();
  });

  test("carries an optional internal `detail`", () => {
    const parsed = ErrorPayload.parse({
      code: "core/internal",
      status: 500,
      message: "Something unexpected happened.",
      detail: "stack-ish context",
    });
    expect(parsed.detail).toBe("stack-ish context");
  });

  test("the validation member carries field-level issues", () => {
    const parsed = ErrorPayload.parse({
      code: "validation/invalid_input",
      status: 400,
      message: "Invalid input.",
      issues: [{ path: ["email"], message: "Required", code: "invalid_type" }],
    });
    if (parsed.code !== "validation/invalid_input") throw new Error("narrowing failed");
    // Also the compile-time guard on the adopter seam: `.issues` resolves only because the open
    // member narrowed away with every other. Unbrand `ExtendedErrorCode` and this line stops
    // typechecking — for us here, and for every consumer that narrows on a code.
    expect(parsed.issues[0]?.path).toEqual(["email"]);
  });

  test("covers every code in the initial taxonomy", () => {
    const taxonomy: Array<[string, number]> = [
      ["validation/invalid_input", 400],
      ["auth/invalid_token", 401],
      ["auth/forbidden", 403],
      ["auth/account_suspended", 403],
      ["auth/account_deleted", 403],
      ["auth/handoff_invalid", 400],
      ["auth/attestation_missing", 400],
      ["auth/attestation_failed", 403],
      ["auth/attestation_config", 500],
      ["auth/guest_required", 403],
      ["auth/guest_merge_failed", 500],
      ["auth/handle_length", 400],
      ["auth/handle_charset", 400],
      ["auth/handle_taken", 409],
      ["auth/handle_rejected", 400],
      ["auth/handle_in_review", 400],
      ["auth/handle_cooldown", 409],
      ["auth/handle_not_set", 409],
      ["auth/handle_changed", 409],
      ["auth/handle_none_free", 409],
      ["core/not_found", 404],
      ["core/conflict", 409],
      ["rate_limit/exceeded", 429],
      ["core/internal", 500],
      ["cloudflare/not_configured", 500],
      ["cloudflare/request_failed", 502],
      ["cloudflare/invalid_response", 502],
      ["secrets/not_found", 404],
      ["secrets/already_exists", 409],
      ["secrets/invalid_value", 400],
      ["secrets/crypto_failed", 500],
      ["secrets/rotation_unrecorded", 500],
      ["secrets/rotation_unsupported", 409],
      ["turnstile/missing_token", 400],
      ["turnstile/failed", 403],
      ["turnstile/config", 500],
      ["turnstile/analytics_window", 400],
      ["turnstile/analytics_unavailable", 409],
      ["turnstile/analytics_forbidden", 409],
      ["media/analytics_forbidden", 409],
      ["core/upstream_failed", 502],
      ["core/upstream_timeout", 504],
      ["core/payload_too_large", 413],
      ["core/webhook_unverified", 401],
    ];
    for (const [code, status] of taxonomy) {
      const base: Record<string, unknown> = { code, status, message: "m" };
      if (code === "validation/invalid_input") base.issues = [];
      expect(() => ErrorPayload.parse(base)).not.toThrow();
    }
  });
});

describe("input required (a run that may not ask)", () => {
  test("`input/required` names the flag that answers it, and every value that flag takes", () => {
    const parsed = ErrorPayload.parse({
      code: "input/required",
      status: 400,
      message: "Which worker? This run may not ask.",
      flag: "--worker",
      choices: ["api", "admin"],
    });
    if (parsed.code !== "input/required") throw new Error("narrowing failed");
    expect(parsed.flag).toBe("--worker");
    expect(parsed.choices).toEqual(["api", "admin"]);
  });

  test("`flag` is null when only a person or a piped document can answer, and `choices` may be absent", () => {
    const parsed = ErrorPayload.parse({ code: "input/required", status: 400, message: "m", flag: null });
    if (parsed.code !== "input/required") throw new Error("narrowing failed");
    expect(parsed.flag).toBeNull();
    expect(parsed.choices).toBeUndefined();
  });

  test("`flag` and `choices` cross to the operator's `--json` line, because they are public fields", () => {
    const wire = PublicErrorPayload.parse({
      code: "input/required",
      status: 400,
      message: "m",
      flag: "--scope",
      choices: ["project", "user"],
      action: "Pass --scope.",
      detail: "internal",
    });
    expect(wire).toEqual({
      code: "input/required",
      status: 400,
      message: "m",
      flag: "--scope",
      choices: ["project", "user"],
    });
  });

  test("a payload that omits `flag` is refused — saying nothing is not the same as saying no flag exists", () => {
    expect(() => ErrorPayload.parse({ code: "input/required", status: 400, message: "m" })).toThrow();
  });

  test("it is a 400 and nothing else", () => {
    expect(() => KitErrorPayload.parse({ code: "input/required", status: 409, message: "m", flag: null })).toThrow();
  });
});

describe("precondition and person (two refusals the CLI tells apart by exit code)", () => {
  test("`core/precondition_failed` is a 412 and nothing else", () => {
    expect(ErrorPayload.parse({ code: "core/precondition_failed", status: 412, message: "m" }).status).toBe(412);
    expect(() => KitErrorPayload.parse({ code: "core/precondition_failed", status: 400, message: "m" })).toThrow();
  });

  test("`core/person_required` is a 403 and nothing else", () => {
    expect(ErrorPayload.parse({ code: "core/person_required", status: 403, message: "m" }).status).toBe(403);
    expect(() => KitErrorPayload.parse({ code: "core/person_required", status: 400, message: "m" })).toThrow();
  });

  test("both keep `action` off the wire, like every other kit code", () => {
    for (const [code, status] of [
      ["core/precondition_failed", 412],
      ["core/person_required", 403],
    ] as const) {
      const wire = PublicErrorPayload.parse({ code, status, message: "m", action: "Run pithy provision." });
      expect(wire).toEqual({ code, status, message: "m" });
    }
  });
});

describe("upstream failure (a dependency we do not control)", () => {
  test("`core/upstream_failed` is a 502 — the dependency answered, and unusably", () => {
    const parsed = ErrorPayload.parse({
      code: "core/upstream_failed",
      status: 502,
      message: "An upstream service could not be reached.",
      detail: "GET https://customer.example/admin/users → 500",
    });
    expect(parsed.code).toBe("core/upstream_failed");
    expect(parsed.status).toBe(502);
  });

  test("`core/upstream_timeout` is a 504 — the hop, not this service, ran out of time", () => {
    const parsed = ErrorPayload.parse({
      code: "core/upstream_timeout",
      status: 504,
      message: "An upstream service did not answer in time.",
    });
    expect(parsed.status).toBe(504);
  });

  test("neither upstream code may be pinned to a 500 — that would blame the wrong system", () => {
    expect(() => ErrorPayload.parse({ code: "core/upstream_failed", status: 500, message: "x" })).toThrow();
    expect(() => ErrorPayload.parse({ code: "core/upstream_timeout", status: 500, message: "x" })).toThrow();
  });
});

describe("ExtendedErrorPayload (the adopter seam)", () => {
  test("accepts an adopter-namespaced code the kit does not define", () => {
    const parsed = ErrorPayload.parse({
      code: "connect/device_code_expired",
      status: 410,
      message: "That device code has expired.",
      action: "Run pithy dashboard connect again.",
    });
    expect(parsed.code).toBe("connect/device_code_expired");
    expect(parsed.status).toBe(410);
  });

  test("carries `detail` in memory, exactly like a kit member", () => {
    const parsed = ErrorPayload.parse({
      code: "keys/rotation_locked",
      status: 409,
      message: "A rotation is already running.",
      detail: "lock held by job 7",
    });
    expect(parsed.detail).toBe("lock held by job 7");
  });

  test("refuses a code the kit already owns — the seam extends the taxonomy, it never redefines it", () => {
    // The guard that keeps the closed set closed: without it, `auth/forbidden` with the wrong
    // status would stop failing and start parsing as an adopter code.
    expect(() => ErrorPayload.parse({ code: "auth/forbidden", status: 401, message: "x" })).toThrow();
    expect(() => ErrorPayload.parse({ code: "core/internal", status: 418, message: "x" })).toThrow();
  });

  test("refuses any code in a kit domain, not just the exact ones the kit spells today", () => {
    // The reserved-namespace rule. It is what keeps a capability's typo — `payments/verifcation_failed`
    // — a hard failure instead of a valid adopter code with a status nobody pinned, and it leaves the
    // kit free to add codes under its own domains without landing on top of an adopter's.
    expect(() => ErrorPayload.parse({ code: "payments/verifcation_failed", status: 400, message: "x" })).toThrow();
    expect(() => ErrorPayload.parse({ code: "core/anything_at_all", status: 400, message: "x" })).toThrow();
    expect(() => ErrorPayload.parse({ code: "testers/brand_new", status: 409, message: "x" })).toThrow();
  });

  test("refuses a code that is not `domain/reason`", () => {
    for (const code of ["unnamespaced", "Connect/DeviceCode", "connect/", "/expired", "a/b/c", "connect/device code"]) {
      expect(() => ErrorPayload.parse({ code, status: 400, message: "x" })).toThrow();
    }
  });

  test("refuses a status outside the 4xx/5xx error range", () => {
    for (const status of [200, 302, 399, 600, 404.5]) {
      expect(() => ErrorPayload.parse({ code: "connect/nope", status, message: "x" })).toThrow();
    }
  });

  test("KitErrorPayload stays closed — the adopter seam is on ErrorPayload, not under it", () => {
    expect(() => KitErrorPayload.parse({ code: "connect/device_code_expired", status: 410, message: "x" })).toThrow();
  });

  test("refuses a code segment long enough to be a payload of its own", () => {
    // Every kit code was a literal, so `code` was bounded by construction. The open member has to
    // bound it by rule: this string arrives from a customer's Worker on the decode side, and lands
    // whole in a log line and an audit row.
    expect(() => ErrorPayload.parse({ code: `connect/${"a".repeat(200)}`, status: 400, message: "x" })).toThrow();
    expect(() => ErrorPayload.parse({ code: `${"a".repeat(200)}/expired`, status: 400, message: "x" })).toThrow();
  });
});

/**
 * The population of the kit's closed taxonomy. Written down, deliberately, rather than read off
 * either union — an expectation computed from its own subject passes whatever the subject says, and
 * a parity check alone cannot see a *matched pair* of deletions, because the two lists stay equal
 * all the way down to empty. Both unions are measured against this number and never against each
 * other's length. Changing the taxonomy's size is a deliberate act; changing this line is part of it.
 *
 * **The four sites, so one red gate names them all.** This number is written by hand in four places on
 * purpose. Adding or removing a kit error code moves every one of them, and they live in
 * three packages that do not run each other's tests — so a contributor who fixes only the one that went
 * red ships the other three red. They are:
 *
 *   packages/core/src/error/payload.test.ts            KIT_ERROR_CODE_COUNT
 *   packages/cli/src/ci/catalogCoverage.test.ts        KIT_ERROR_CODE_COUNT
 *   packages/i18n/src/catalogs/es/errors.test.ts       KIT_ERROR_CODE_COUNT
 *   packages/i18n/src/catalogs/es/catalogs.test.ts     the inline toHaveLength
 *
 * And the code itself also needs: the Spanish sentence in `packages/i18n/src/catalogs/es/errors.ts`,
 * and `bun run docs-catalog` to regenerate `docs/catalog.generated.json`.
 */
const KIT_ERROR_CODE_COUNT = 196;

/** One member of either kit union — the public projection or its `action`/`detail` twin. */
type KitUnionMember = (typeof KitErrorPayload | typeof KitPublicErrorPayload)["options"][number];

/**
 * The `code` literal of one union member, or a throw. A member whose discriminator cannot be read is
 * the one case a gate must never wave through: skipping it drops that code out of both lists at once,
 * which is precisely the drift the gate exists to catch, and the suite goes green on it.
 */
function codeOf(member: KitUnionMember): string {
  const read = z.string().min(1).safeParse(member.shape.code.value);
  if (!read.success) {
    throw new PithyError({
      code: "core/internal",
      status: 500,
      message: "A member of the kit error taxonomy has no readable `code` literal.",
      detail: `Member: ${member.description ?? "(no description)"}`,
    });
  }
  return read.data;
}

/** Every code in one union, sorted. Sorted rather than a set, so a duplicated member still shows. */
function codesOf(union: typeof KitErrorPayload | typeof KitPublicErrorPayload): string[] {
  return union.options.map(codeOf).sort();
}

describe("META: the kit's two unions", () => {
  // The reserved-domain set and the wire projection are both derived from these unions. A code
  // added to one and not the other unreserves its domain *and* makes `HttpError.encode` throw
  // from inside Hono's onError — a failure on the error path, which is the worst place for one.
  // Worse than the throw: `KitPublicErrorPayload` is the security boundary, the shape with no
  // `detail`. A code that reaches the wire without a member there is a field somebody assumed was
  // stripped, no longer stripped. Two hand-maintained lists are the whole of what stands in the way.
  const internalCodes = codesOf(KitErrorPayload);
  const publicCodes = codesOf(KitPublicErrorPayload);

  test("the internal union holds exactly the pinned population", () => {
    expect(internalCodes.length).toBe(KIT_ERROR_CODE_COUNT);
    expect(new Set(internalCodes).size).toBe(KIT_ERROR_CODE_COUNT);
  });

  test("the public union holds exactly the pinned population", () => {
    expect(publicCodes.length).toBe(KIT_ERROR_CODE_COUNT);
    expect(new Set(publicCodes).size).toBe(KIT_ERROR_CODE_COUNT);
  });

  test("every code in the full union has a public projection", () => {
    // Direction one: a code added to `KitErrorPayload` alone. Its throw would be on the encode side
    // of the HTTP codec, and its `detail` would have no shape declared to strip it.
    expect(internalCodes.filter((code) => !publicCodes.includes(code))).toEqual([]);
  });

  test("every code in the public union has a full member", () => {
    // Direction two: a code added to `KitPublicErrorPayload` alone. A gate that only ran the other
    // way would be green here, and half a gate is the shape this repo keeps shipping.
    expect(publicCodes.filter((code) => !internalCodes.includes(code))).toEqual([]);
  });

  test("define exactly the same codes, member for member", () => {
    expect(publicCodes).toEqual(internalCodes);
  });
});

describe("PublicErrorPayload (the wire shape)", () => {
  test("strips `detail` on parse — it is not part of the public shape", () => {
    const parsed = PublicErrorPayload.parse({
      code: "core/internal",
      status: 500,
      message: "Something unexpected happened.",
      detail: "secret context",
    });
    expect("detail" in parsed).toBe(false);
  });

  test("strips `detail` from an adopter-defined payload too — the boundary is not per-code", () => {
    const parsed = PublicErrorPayload.parse({
      code: "connect/device_code_expired",
      status: 410,
      message: "That device code has expired.",
      detail: "code 9f2c issued to org 3",
    });
    expect("detail" in parsed).toBe(false);
    expect(JSON.stringify(parsed)).not.toContain("9f2c");
  });
});

/**
 * **`kitErrorStatus` — the status a code carries when the payload it came from did not survive.**
 *
 * Every expectation here is a hand-written pair. Reading either half off `KitErrorPayload` would be
 * asking the subject to grade itself: the function is derived from that union, so a test derived
 * from it too would pass on any union at all, including one where every status had moved.
 */
describe("kitErrorStatus", () => {
  test("a kit code answers the status its member pins", () => {
    expect(kitErrorStatus("secrets/already_exists")).toBe(409);
    expect(kitErrorStatus("secrets/invalid_value")).toBe(400);
    expect(kitErrorStatus("core/not_found")).toBe(404);
    expect(kitErrorStatus("cloudflare/request_failed")).toBe(502);
    expect(kitErrorStatus("core/upstream_timeout")).toBe(504);
    expect(kitErrorStatus("core/workflow_failed")).toBe(500);
  });

  test("a code the kit does not define answers nothing, rather than a guess", () => {
    // An adopter's own, a D1 fault class, `classifiedSteps`' word for a throw nothing recognizes, and
    // a typo. None has a pinned status, and inventing one is how a 502 got attached to a 409.
    expect(kitErrorStatus("connect/device_code_expired")).toBeUndefined();
    expect(kitErrorStatus("d1/transient")).toBeUndefined();
    expect(kitErrorStatus("unclassified")).toBeUndefined();
    expect(kitErrorStatus("secrets/already_exsits")).toBeUndefined();
  });

  test("`core/workflow_failed` and `cloudflare/request_failed` are a different pair, both halves", () => {
    // A Workflow that ran and terminally failed is not the Cloudflare API refusing a call, and neither
    // the code nor the status may say it is.
    expect(kitErrorStatus("core/workflow_failed")).not.toBe(kitErrorStatus("cloudflare/request_failed"));
    expect(kitErrorStatus("core/workflow_failed")).toBe(500);
    expect(kitErrorStatus("cloudflare/request_failed")).toBe(502);
  });
});

describe("ValidationIssue", () => {
  test("validates a field-level failure", () => {
    const issue = ValidationIssue.parse({ path: ["user", 0, "email"], message: "Required", code: "invalid_type" });
    expect(issue.path).toEqual(["user", 0, "email"]);
  });
});
