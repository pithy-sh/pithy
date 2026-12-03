// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { BasinError } from "../error";
import { fakeFetch } from "../testing/fakeFetch";
import {
  ACCOUNT,
  BUCKET,
  deleted,
  listed,
  pipelineCreated,
  sinkCreated,
  sinkFailures,
  streamCreated,
} from "../testing/probe";
import { createPipelinesClient, pipelineSql, type StreamField } from "./client";

const BASE = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/pipelines/v1`;
const FIELDS: StreamField[] = [
  { name: "id", type: "string", required: true },
  { name: "n", type: "int64", required: false },
  { name: "ts", type: "timestamp", required: true },
  { name: "tags", type: "list", items: { type: "string" }, required: false },
];

function client(fake: ReturnType<typeof fakeFetch>) {
  return createPipelinesClient({ accountId: ACCOUNT, token: "edit-token", fetch: fake.fetch });
}

describe("createPipelinesClient", () => {
  it("creates a structured stream with HTTP ingest behind a token and a Worker binding", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: `${BASE}/streams`,
      reply: { json: streamCreated("3fe2", "app_events_stream", FIELDS) },
    });
    const stream = await client(fake).createStream("app_events_stream", FIELDS);
    expect(stream.endpoint).toBe("https://3fe2.ingest.cloudflare.com");
    expect(fake.requests[0]?.body).toEqual({
      name: "app_events_stream",
      format: { type: "json" },
      http: { enabled: true, authentication: true },
      worker_binding: { enabled: true },
      schema: { fields: FIELDS },
    });
  });

  it("creates a schema-less stream when given no fields: one json column its rows arrive in as { value }", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: `${BASE}/streams`,
      reply: { json: streamCreated("3fe3", "app_events_stream", [{ name: "value", type: "json", required: true }]) },
    });
    await client(fake).createStream("app_events_stream");
    expect(fake.requests[0]?.body).toEqual({
      name: "app_events_stream",
      format: { type: "json" },
      http: { enabled: true, authentication: true },
      worker_binding: { enabled: true },
    });
  });

  it("creates a basin_catalog sink with no partition spec, no partitioning and no sort order", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: `${BASE}/sinks`,
      reply: { json: sinkCreated("576d", "app_events_sink", "app", "events__1") },
    });
    await client(fake).createSink({
      name: "app_events_sink",
      bucket: BUCKET,
      namespace: "app",
      table: "events__1",
      catalogToken: "cat-token",
    });
    const body = fake.requests[0]?.body as { config: Record<string, unknown>; type: string };
    expect(body.type).toBe("basin_catalog");
    expect(Object.keys(body.config).sort()).toEqual(["bucket", "namespace", "rolling_policy", "table_name", "token"]);
    expect(body.config.rolling_policy).toEqual({ interval_seconds: 60, file_size_bytes: 104857600 });
  });

  it("refuses a roll interval under Basin's 60-second minimum before sending", async () => {
    const fake = fakeFetch();
    expect(() =>
      client(fake).createSink({
        name: "s",
        bucket: BUCKET,
        namespace: "app",
        table: "t",
        catalogToken: "x",
        rollingPolicy: { intervalSeconds: 10, fileSizeBytes: 1 },
      }),
    ).toThrow(BasinError);
    expect(fake.requests).toEqual([]);
  });

  it("surfaces the 422s Basin answers a partition spec or an existing table with", async () => {
    for (const recorded of [sinkFailures.partitionSpec, sinkFailures.privatePreview, sinkFailures.existingTable]) {
      const fake = fakeFetch({
        method: "POST",
        url: `${BASE}/sinks`,
        reply: { status: recorded.status, json: recorded.body },
      });
      const error = await client(fake)
        .createSink({ name: "s", bucket: BUCKET, namespace: "app", table: "t", catalogToken: "x" })
        .catch((thrown: unknown) => thrown);
      expect(error).toBeInstanceOf(BasinError);
      expect(error).toMatchObject({ kind: "rejected", status: 422, code: 1012 });
    }
  });

  it("creates the pipeline that copies the stream into the sink", async () => {
    const sql = "INSERT INTO app_events_sink SELECT * FROM app_events_stream";
    const fake = fakeFetch({
      method: "POST",
      url: `${BASE}/pipelines`,
      reply: { json: pipelineCreated("da20", "app_events_pipeline", sql) },
    });
    const pipeline = await client(fake).createPipeline("app_events_pipeline", "app_events_stream", "app_events_sink");
    expect(pipeline.status).toBe("running");
    expect(fake.requests[0]?.body).toEqual({ name: "app_events_pipeline", sql });
  });

  it("creates a pipeline from the SQL it is given, and reads its creation time", async () => {
    const sql = "INSERT INTO app_events_sink SELECT value->>'id' AS id FROM app_events_stream";
    const fake = fakeFetch({
      method: "POST",
      url: `${BASE}/pipelines`,
      reply: { json: pipelineCreated("da21", "app_events_pipeline", sql) },
    });
    const pipeline = await client(fake).createPipeline(
      "app_events_pipeline",
      "app_events_stream",
      "app_events_sink",
      sql,
    );
    expect(fake.requests[0]?.body).toEqual({ name: "app_events_pipeline", sql });
    expect(pipeline.created_at).toBe("2026-12-02T00:35:55.697Z");
  });

  it("refuses a name Pipelines SQL cannot carry unquoted", () => {
    expect(() => pipelineSql("events; drop", "sink")).toThrow(BasinError);
    expect(() => pipelineSql("Events", "sink")).toThrow(BasinError);
  });

  it("pages a list until total_count is reached", async () => {
    const page = (n: number, total: number) => ({
      ...listed([{ id: `s${n}`, name: `stream_${n}` }]),
      result_info: { count: 1, page: n, per_page: 1, total_count: total },
    });
    const fake = fakeFetch(
      { method: "GET", url: `${BASE}/streams?page=1&per_page=100`, reply: { json: page(1, 2) } },
      { method: "GET", url: `${BASE}/streams?page=2&per_page=100`, reply: { json: page(2, 2) } },
    );
    expect((await client(fake).listStreams()).map((stream) => stream.id)).toEqual(["s1", "s2"]);
  });

  it("deletes each kind by id", async () => {
    const fake = fakeFetch(
      { method: "DELETE", url: `${BASE}/pipelines/p1`, reply: { json: deleted } },
      { method: "DELETE", url: `${BASE}/sinks/k1`, reply: { json: deleted } },
      { method: "DELETE", url: `${BASE}/streams/s1`, reply: { json: deleted } },
    );
    const pipelines = client(fake);
    await pipelines.deletePipeline("p1");
    await pipelines.deleteSink("k1");
    await pipelines.deleteStream("s1");
    expect(fake.requests.map((request) => request.url)).toEqual([
      `${BASE}/pipelines/p1`,
      `${BASE}/sinks/k1`,
      `${BASE}/streams/s1`,
    ]);
  });

  it("treats a delete Basin answers 404 as already done, and throws every other failure", async () => {
    const notFound = {
      status: 404,
      json: { success: false, errors: [{ code: 1000, message: "not found" }], result: null },
    };
    const gone = fakeFetch(
      { method: "DELETE", url: `${BASE}/pipelines/p1`, reply: notFound },
      { method: "DELETE", url: `${BASE}/sinks/k1`, reply: notFound },
      { method: "DELETE", url: `${BASE}/streams/s1`, reply: notFound },
    );
    const pipelines = client(gone);
    await pipelines.deletePipeline("p1");
    await pipelines.deleteSink("k1");
    await pipelines.deleteStream("s1");
    const refused = fakeFetch({
      method: "DELETE",
      url: `${BASE}/streams/s1`,
      reply: {
        status: 403,
        json: { success: false, errors: [{ code: 10000, message: "Authentication error" }], result: null },
      },
    });
    await expect(client(refused).deleteStream("s1")).rejects.toMatchObject({ kind: "auth" });
  });

  it("refuses a stream whose id is missing from the answer", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: `${BASE}/streams`,
      reply: { json: { success: true, errors: [], result: { name: "x" } } },
    });
    await expect(client(fake).createStream("x", FIELDS)).rejects.toMatchObject({ kind: "invalid_response" });
  });
});
