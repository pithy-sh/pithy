// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";
import { BasinError, type BasinErrorKind, classifyFailure } from "../error";

/** The `fetch` every client calls. Inject one in tests; the global one is the default. */
export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** What a REST client needs to reach Cloudflare: a fetch and a bearer token. */
export interface RestOptions {
  /** A Cloudflare API token carrying the permissions the client's calls need. */
  readonly token: string;
  /** The fetch to call. Defaults to the global `fetch`. */
  readonly fetch?: Fetch;
}

/** One request a client sends. */
export interface RestRequest {
  readonly method: "GET" | "POST" | "PUT" | "DELETE";
  readonly url: string;
  /** A JSON body, sent with `content-type: application/json`. */
  readonly body?: unknown;
  /** A JSON body already encoded, sent as it is in place of `body`. */
  readonly encodedBody?: string;
  readonly signal?: AbortSignal;
}

/** One failure in a Cloudflare v4 envelope. */
export const CloudflareFailure = z
  .looseObject({
    code: z.number().int().describe("Cloudflare's numeric error code."),
    message: z.string().describe("What failed, in Cloudflare's words."),
  })
  .describe("One failure a Cloudflare API reported.");
export type CloudflareFailure = z.infer<typeof CloudflareFailure>;

/**
 * The Cloudflare v4 envelope, with `result` left to the caller's schema.
 *
 * `messages` is an array of strings from Basin SQL and an array of objects from the Pipelines and
 * catalog APIs, so both are accepted.
 */
export const CloudflareEnvelope = z
  .looseObject({
    success: z.boolean().describe("Whether the call succeeded."),
    errors: z.array(CloudflareFailure).describe("Every failure the call reported. Empty on success."),
    messages: z
      .array(z.union([z.string(), z.looseObject({ message: z.string().describe("The message text.") })]))
      .optional()
      .describe("Notes the call returned, as strings or as objects."),
    result: z.unknown().describe("The call's result, validated by the caller's schema."),
  })
  .describe("The envelope every Cloudflare v4 API answers with.");

/** The body Basin's Iceberg REST catalog answers a failure with. */
const IcebergFailure = z.looseObject({
  error: z.looseObject({
    message: z.string(),
    type: z.string().optional(),
    code: z.number().int().optional(),
  }),
});

function describeIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 3)
    .map((issue) => `${issue.path.length === 0 ? "(root)" : issue.path.join(".")}: ${issue.message}`)
    .join("; ");
}

/** Send a request and return the response, turning a network failure into a {@link BasinError}. */
export async function send(options: RestOptions, request: RestRequest): Promise<Response> {
  const headers: Record<string, string> = { authorization: `Bearer ${options.token}` };
  const body = request.encodedBody ?? (request.body === undefined ? undefined : JSON.stringify(request.body));
  if (body !== undefined) headers["content-type"] = "application/json";
  const fetcher = options.fetch ?? globalThis.fetch;
  try {
    return await fetcher(request.url, {
      method: request.method,
      headers,
      ...(body === undefined ? {} : { body }),
      ...(request.signal === undefined ? {} : { signal: request.signal }),
    });
  } catch (error) {
    if (request.signal?.aborted === true) throw error;
    throw new BasinError("network", `${request.method} ${redactUrl(request.url)} got no answer.`, { cause: error });
  }
}

/**
 * Read a response's body, turning a body that broke off into a {@link BasinError}: classified on the status when it
 * failed, and `network` when it succeeded, since the answer was never read.
 */
async function readBody(response: Response, request: RestRequest, what: string): Promise<string> {
  try {
    return await response.text();
  } catch (error) {
    if (request.signal?.aborted === true) throw error;
    if (!response.ok) {
      throw new BasinError(classifyFailure(response.status, ""), `${what} failed with HTTP ${response.status}.`, {
        status: response.status,
        cause: error,
        ...retryAfterOf(response),
      });
    }
    throw new BasinError(
      "network",
      `${request.method} ${redactUrl(request.url)} answered ${response.status}, and its body could not be read.`,
      { status: response.status, cause: error },
    );
  }
}

/** A URL without its query string, for messages. */
function redactUrl(url: string): string {
  const at = url.indexOf("?");
  return at === -1 ? url : url.slice(0, at);
}

/**
 * Parse a body as JSON, or say what Basin answered with instead.
 *
 * A failed status whose body is not JSON, such as an edge's HTML error page, is classified on its status,
 * so a 5xx stays an `edge` failure and is retried. Only a success that is not JSON is `invalid_response`.
 */
export function parseJson(
  text: string,
  status: number,
  what: string,
  decode: (text: string) => unknown = JSON.parse,
): unknown {
  try {
    return decode(text);
  } catch (error) {
    if (status < 200 || status > 299) {
      throw new BasinError(classifyFailure(status, ""), `${what} failed with HTTP ${status}.`, {
        status,
        cause: error,
      });
    }
    throw new BasinError("invalid_response", `${what} answered ${status} with a body that is not JSON.`, {
      status,
      cause: error,
    });
  }
}

/**
 * The wait a `Retry-After` header asks for, in milliseconds: a whole number of seconds, or an HTTP date, a past one
 * being no wait. `undefined` for no header, or one that is neither.
 */
export function retryAfterMs(header: string | null, now: number = Date.now()): number | undefined {
  if (header === null) return undefined;
  const value = header.trim();
  if (/^\d+$/.test(value)) return Number(value) * 1000;
  if (!/[a-z]/i.test(value)) return undefined;
  const at = Date.parse(value);
  return Number.isNaN(at) ? undefined : Math.max(0, at - now);
}

/** A failed response's `Retry-After`, as the {@link BasinError} option that carries it, or nothing. */
export function retryAfterOf(response: Response): { readonly retryAfterMs?: number } {
  const wait = retryAfterMs(response.headers.get("retry-after"));
  return wait === undefined ? {} : { retryAfterMs: wait };
}

/** The {@link BasinError} for a failure Cloudflare reported in its envelope. */
export function envelopeFailure(
  status: number,
  failures: readonly CloudflareFailure[],
  what: string,
  options: { readonly retryAfterMs?: number; readonly sql?: string } = {},
): BasinError {
  const first = failures[0];
  const message = first?.message ?? `HTTP ${status}`;
  const kind: BasinErrorKind = classifyFailure(status, message, first?.code);
  return new BasinError(kind, `${what} failed: ${message}`, {
    status,
    ...(first === undefined ? {} : { code: first.code }),
    ...options,
  });
}

/**
 * The {@link BasinError} for a failed status from a v4 API: the envelope's failure when the body is one, otherwise
 * classified on the status alone, so an edge's HTML error page is still an `edge` failure. Either carries the
 * response's `Retry-After`.
 */
export function cloudflareFailure(
  response: Response,
  text: string,
  what: string,
  options: { readonly sql?: string } = {},
): BasinError {
  const extra = { ...options, ...retryAfterOf(response) };
  const envelope = CloudflareEnvelope.safeParse(safeJson(text));
  if (envelope.success) return envelopeFailure(response.status, envelope.data.errors, what, extra);
  return new BasinError(classifyFailure(response.status, ""), `${what} failed with HTTP ${response.status}.`, {
    status: response.status,
    ...extra,
  });
}

/**
 * Call a Cloudflare v4 API and return its `result`, validated by `schema`.
 *
 * A failure Cloudflare reports is thrown as a {@link BasinError} classified on its message and status,
 * and so is a failed status whose body is not an envelope. A `2xx` body that is not JSON, not an envelope,
 * or whose `result` the schema refuses is thrown as `invalid_response`, so nothing unvalidated reaches the
 * caller. A `204` has no body and returns `null` through the schema.
 */
export async function callCloudflare<T extends z.ZodType>(
  options: RestOptions,
  request: RestRequest,
  schema: T,
  what: string,
): Promise<z.output<T>> {
  return (await callCloudflarePage(options, request, schema, what)).result;
}

/** {@link callCloudflare}, also returning the envelope's `result_info`, which a list call pages on. */
export async function callCloudflarePage<T extends z.ZodType>(
  options: RestOptions,
  request: RestRequest,
  schema: T,
  what: string,
): Promise<{ result: z.output<T>; resultInfo: unknown }> {
  const response = await send(options, request);
  const text = await readBody(response, request, what);
  if (response.status === 204 || (response.ok && text.trim() === "")) {
    return { result: validate(schema, null, response.status, what), resultInfo: undefined };
  }

  if (!response.ok) throw cloudflareFailure(response, text, what);

  const body = parseJson(text, response.status, what);
  const envelope = CloudflareEnvelope.safeParse(body);
  if (!envelope.success) {
    throw new BasinError(
      "invalid_response",
      `${what} answered with an unexpected body: ${describeIssues(envelope.error)}.`,
      {
        status: response.status,
      },
    );
  }
  if (!envelope.data.success) throw envelopeFailure(response.status, envelope.data.errors, what);
  return {
    result: validate(schema, envelope.data.result, response.status, what),
    resultInfo: (envelope.data as Record<string, unknown>).result_info,
  };
}

/**
 * Call Basin's Iceberg REST catalog and return its body, validated by `schema`.
 *
 * The catalog speaks the Iceberg REST protocol, not the v4 envelope: a success is the bare document, and
 * a failure is `{ error: { message, type, code } }`. Pass `decode` to read a success some other way than
 * `JSON.parse`, such as one that keeps a 64-bit snapshot id exact.
 */
export async function callIceberg<T extends z.ZodType>(
  options: RestOptions,
  request: RestRequest,
  schema: T,
  what: string,
  decode?: (text: string) => unknown,
): Promise<z.output<T>> {
  const response = await send(options, request);
  const text = await readBody(response, request, what);
  if (!response.ok) {
    const failure = text.trim() === "" ? undefined : IcebergFailure.safeParse(safeJson(text));
    const message = failure?.success === true ? failure.data.error.message : `HTTP ${response.status}`;
    throw new BasinError(classifyFailure(response.status, message), `${what} failed: ${message}`, {
      status: response.status,
      ...retryAfterOf(response),
    });
  }
  if (text.trim() === "") return validate(schema, null, response.status, what);
  return validate(schema, parseJson(text, response.status, what, decode), response.status, what);
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** Validate a value with `schema`, or throw `invalid_response` naming what was wrong. */
export function validate<T extends z.ZodType>(schema: T, value: unknown, status: number, what: string): z.output<T> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new BasinError(
      "invalid_response",
      `${what} answered with an unexpected body: ${describeIssues(parsed.error)}.`,
      {
        status,
      },
    );
  }
  return parsed.data;
}
