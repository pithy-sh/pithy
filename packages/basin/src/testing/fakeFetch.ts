// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Fetch } from "../rest/http";

/** One request a {@link fakeFetch} received. */
export interface RecordedRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: Record<string, string>;
  /** The body parsed as JSON, or the raw text when it is not JSON, or `undefined` when there was none. */
  readonly body: unknown;
  /** The body exactly as sent, when it was a string. */
  readonly text: string | undefined;
}

/** What a route answers: a status and a JSON body, or a raw string body. */
export interface FakeReply {
  readonly status?: number;
  readonly json?: unknown;
  readonly text?: string;
}

/** A route: a method and URL matcher, and the reply or a function that builds one. */
export interface FakeRoute {
  readonly method: string;
  readonly url: string | RegExp;
  readonly reply: FakeReply | ((request: RecordedRequest) => FakeReply | Promise<FakeReply>);
}

/** A fetch that answers from a route table and records every request, for tests that must reach no network. */
export interface FakeFetch {
  readonly fetch: Fetch;
  readonly requests: RecordedRequest[];
  /** Add routes; a later route wins over an earlier one for the same request. */
  readonly on: (...routes: FakeRoute[]) => void;
}

function matches(route: FakeRoute, method: string, url: string): boolean {
  if (route.method !== method) return false;
  return typeof route.url === "string" ? route.url === url : route.url.test(url);
}

function parseBody(body: unknown): unknown {
  if (typeof body !== "string") return undefined;
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return body;
  }
}

/**
 * A `fetch` over a route table. A request no route matches answers 599, so a test that forgot a route
 * fails on the request it forgot rather than reaching the network.
 */
export function fakeFetch(...initial: FakeRoute[]): FakeFetch {
  const routes: FakeRoute[] = [...initial];
  const requests: RecordedRequest[] = [];
  const fetch: Fetch = async (input, init = {}) => {
    const method = init.method ?? "GET";
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    const text = typeof init.body === "string" ? init.body : undefined;
    const request: RecordedRequest = { method, url: input, headers, body: parseBody(init.body), text };
    requests.push(request);
    const route = [...routes].reverse().find((candidate) => matches(candidate, method, input));
    if (route === undefined) return new Response(`no route for ${method} ${input}`, { status: 599 });
    const reply = typeof route.reply === "function" ? await route.reply(request) : route.reply;
    const answer = reply.text ?? (reply.json === undefined ? "" : JSON.stringify(reply.json));
    const status = reply.status ?? 200;
    return new Response(status === 204 ? null : answer, {
      status,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetch, requests, on: (...more) => routes.push(...more) };
}
