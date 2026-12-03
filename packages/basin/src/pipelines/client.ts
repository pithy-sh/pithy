// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";
import { BasinError } from "../error";
import { callCloudflare, callCloudflarePage, type RestOptions } from "../rest/http";

/** The Cloudflare API. */
export const CLOUDFLARE_API = "https://api.cloudflare.com/client/v4";

/** The primitive types a stream schema field can take. */
export const STREAM_PRIMITIVES = [
  "string",
  "int32",
  "int64",
  "float32",
  "float64",
  "bool",
  "timestamp",
  "json",
  "binary",
] as const;

/** One stream schema type: a primitive, a `list` of one type, or a `struct` of named fields. */
export type StreamType =
  | { readonly type: (typeof STREAM_PRIMITIVES)[number] }
  | { readonly type: "list"; readonly items: StreamType }
  | { readonly type: "struct"; readonly fields: readonly StreamField[] };

/** One field of a stream schema. `required: false` is the only way a field is nullable. */
export type StreamField = StreamType & { readonly name: string; readonly required: boolean };

export const StreamTypeSchema: z.ZodType<StreamType> = z.lazy(() =>
  z.union([
    z.looseObject({ type: z.enum(STREAM_PRIMITIVES).describe("A primitive stream type.") }),
    z.looseObject({
      type: z.literal("list").describe("A list."),
      items: StreamTypeSchema.describe("The type of every element."),
    }),
    z.looseObject({
      type: z.literal("struct").describe("A struct."),
      fields: z.array(StreamFieldSchema).describe("The struct's fields, in order."),
    }),
  ]),
);

export const StreamFieldSchema: z.ZodType<StreamField> = z.lazy(() =>
  z.intersection(
    StreamTypeSchema,
    z.looseObject({
      name: z.string().describe("The field's column name, snake_case."),
      required: z.boolean().describe("Whether every row must carry a non-null value."),
    }),
  ),
);

/** A stream, as the Pipelines API describes it. */
export const Stream = z
  .looseObject({
    id: z.string().describe("The stream's id, which a Worker's stream binding names."),
    name: z.string().describe("The stream's name, unique in the account."),
    endpoint: z.string().optional().describe("The HTTP ingest endpoint, https://{id}.ingest.cloudflare.com."),
    schema: z
      .looseObject({ fields: z.array(StreamFieldSchema).describe("The fields.") })
      .optional()
      .describe("The stream's fixed schema."),
  })
  .describe("A Basin Pipelines stream.");
export type Stream = z.infer<typeof Stream>;

/** A sink, as the Pipelines API describes it. */
export const Sink = z
  .looseObject({
    id: z.string().describe("The sink's id."),
    name: z.string().describe("The sink's name, which a pipeline's SQL names."),
    type: z.string().describe("The sink type. This package creates basin_catalog sinks only."),
    config: z
      .looseObject({
        bucket: z.string().optional().describe("The bucket holding the catalog."),
        namespace: z.string().optional().describe("The table's namespace."),
        table_name: z.string().optional().describe("The table the sink creates and writes."),
      })
      .optional()
      .describe("Where the sink writes."),
  })
  .describe("A Basin Pipelines sink.");
export type Sink = z.infer<typeof Sink>;

/** A pipeline, as the Pipelines API describes it. */
export const Pipeline = z
  .looseObject({
    id: z.string().describe("The pipeline's id."),
    name: z.string().describe("The pipeline's name."),
    sql: z.string().optional().describe("The pipeline's INSERT INTO sink SELECT * FROM stream."),
    status: z.string().optional().describe("running, or failed when the sink cannot write."),
    created_at: z.string().optional().describe("When the pipeline was created, ISO-8601."),
  })
  .describe("A Basin Pipelines pipeline.");
export type Pipeline = z.infer<typeof Pipeline>;

/** How often, and at what size, a sink rolls a data file. Basin's minimum interval is 60 seconds. */
export interface RollingPolicy {
  readonly intervalSeconds: number;
  readonly fileSizeBytes: number;
}

export const DEFAULT_ROLLING_POLICY: RollingPolicy = { intervalSeconds: 60, fileSizeBytes: 100 * 1024 * 1024 };

/** A `basin-catalog` sink to create. There is no partition spec and no sort order: neither can be set. */
export interface CreateSink {
  readonly name: string;
  readonly bucket: string;
  readonly namespace: string;
  readonly table: string;
  /** The token the sink writes the catalog with. */
  readonly catalogToken: string;
  readonly rollingPolicy?: RollingPolicy;
}

/** How a {@link createPipelinesClient} is configured. */
export interface PipelinesClientOptions extends RestOptions {
  readonly accountId: string;
  readonly endpoint?: string;
}

const ResultInfo = z.looseObject({ page: z.number(), per_page: z.number(), total_count: z.number() });

/** A Basin Pipelines client: streams, `basin-catalog` sinks and the pipelines that join them. */
export interface PipelinesClient {
  listStreams(): Promise<Stream[]>;
  /** Create a stream typed to `fields`, or, given none, a schema-less one whose rows arrive as `{ "value": row }`. */
  createStream(name: string, fields?: readonly StreamField[]): Promise<Stream>;
  /** Delete a stream by id. One that is already gone counts as deleted, so a cut-short run can finish. */
  deleteStream(id: string): Promise<void>;
  listSinks(): Promise<Sink[]>;
  createSink(sink: CreateSink): Promise<Sink>;
  /** Delete a sink by id. One that is already gone counts as deleted, so a cut-short run can finish. */
  deleteSink(id: string): Promise<void>;
  listPipelines(): Promise<Pipeline[]>;
  /** Create a pipeline from `stream` into `sink`: every row as it is, or through `sql` when given. */
  createPipeline(name: string, stream: string, sink: string, sql?: string): Promise<Pipeline>;
  /** Delete a pipeline by id. One that is already gone counts as deleted, so a cut-short run can finish. */
  deletePipeline(id: string): Promise<void>;
}

/** A name Pipelines SQL can name without quoting. */
const RESOURCE_NAME = /^[a-z][a-z0-9_]*$/;

function checkName(name: string): string {
  if (!RESOURCE_NAME.test(name)) {
    throw new BasinError(
      "refused",
      `"${name}" is not a Pipelines name. Use lowercase letters, digits and underscores.`,
    );
  }
  return name;
}

/** The pipeline SQL that copies every row of a stream into a sink. */
export function pipelineSql(stream: string, sink: string): string {
  return `INSERT INTO ${checkName(sink)} SELECT * FROM ${checkName(stream)}`;
}

/**
 * A Basin Pipelines client over plain `fetch`, every response validated.
 *
 * A sink's config carries exactly `bucket`, `namespace`, `table_name`, `token` and `rolling_policy`. A
 * `basin-catalog` sink always partitions its table `day(__ingest_ts)`: custom partitioning is Private
 * Preview and refused with 422, and a sort order is refused as an unknown field, so neither is offered.
 */
export function createPipelinesClient(options: PipelinesClientOptions): PipelinesClient {
  const base = `${options.endpoint ?? CLOUDFLARE_API}/accounts/${encodeURIComponent(options.accountId)}/pipelines/v1`;

  async function list<T extends z.ZodType>(kind: string, schema: T, what: string): Promise<z.output<T>[]> {
    const found: z.output<T>[] = [];
    for (let page = 1; ; page += 1) {
      const { result, resultInfo } = await callCloudflarePage(
        options,
        { method: "GET", url: `${base}/${kind}?page=${page}&per_page=100` },
        z.array(schema),
        what,
      );
      found.push(...result);
      const info = ResultInfo.safeParse(resultInfo);
      if (!info.success || result.length === 0 || found.length >= info.data.total_count) return found;
    }
  }

  const remove = async (kind: string, id: string, what: string) => {
    try {
      await callCloudflare(
        options,
        { method: "DELETE", url: `${base}/${kind}/${encodeURIComponent(id)}` },
        z.unknown(),
        what,
      );
    } catch (error) {
      if (error instanceof BasinError && error.kind === "not_found") return;
      throw error;
    }
  };

  return {
    listStreams: () => list("streams", Stream, "List streams"),
    createStream: (name, fields) =>
      callCloudflare(
        options,
        {
          method: "POST",
          url: `${base}/streams`,
          body: {
            name: checkName(name),
            format: { type: "json" },
            http: { enabled: true, authentication: true },
            worker_binding: { enabled: true },
            ...(fields === undefined ? {} : { schema: { fields } }),
          },
        },
        Stream,
        `Create stream ${name}`,
      ),
    deleteStream: (id) => remove("streams", id, "Delete stream"),
    listSinks: () => list("sinks", Sink, "List sinks"),
    createSink: (sink) => {
      const policy = sink.rollingPolicy ?? DEFAULT_ROLLING_POLICY;
      if (!Number.isInteger(policy.intervalSeconds) || policy.intervalSeconds < 60) {
        throw new BasinError(
          "refused",
          `A sink rolls at most once a minute. ${policy.intervalSeconds} seconds is too short.`,
        );
      }
      return callCloudflare(
        options,
        {
          method: "POST",
          url: `${base}/sinks`,
          body: {
            name: checkName(sink.name),
            type: "basin_catalog",
            format: { type: "parquet", compression: "zstd" },
            config: {
              bucket: sink.bucket,
              namespace: sink.namespace,
              table_name: sink.table,
              token: sink.catalogToken,
              rolling_policy: { interval_seconds: policy.intervalSeconds, file_size_bytes: policy.fileSizeBytes },
            },
          },
        },
        Sink,
        `Create sink ${sink.name}`,
      );
    },
    deleteSink: (id) => remove("sinks", id, "Delete sink"),
    listPipelines: () => list("pipelines", Pipeline, "List pipelines"),
    createPipeline: (name, stream, sink, sql) =>
      callCloudflare(
        options,
        {
          method: "POST",
          url: `${base}/pipelines`,
          body: { name: checkName(name), sql: sql ?? pipelineSql(stream, sink) },
        },
        Pipeline,
        `Create pipeline ${name}`,
      ),
    deletePipeline: (id) => remove("pipelines", id, "Delete pipeline"),
  };
}
