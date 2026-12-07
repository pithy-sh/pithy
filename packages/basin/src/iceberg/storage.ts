// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { urlResolver } from "icebird/src/fetch.js";
import { signRequest } from "icebird/src/sigv4.js";
import type { buildSnapshotUpdate } from "icebird/src/write/snapshot.js";
import { BasinError, classifyFailure } from "../error";
import { type Fetch, retryAfterOf } from "../rest/http";
import type { StorageConfig } from "./metadata";

/** Where icebird reads and writes a table's files: data files, manifests and manifest lists. */
export type IcebergStorage = Parameters<typeof buildSnapshotUpdate>[0]["resolver"];

/** How {@link createR2Storage} is configured. */
export interface R2StorageOptions {
  /** The credentials a table load vended. */
  readonly config: StorageConfig;
  /** The fetch to call. Defaults to the global `fetch`. */
  readonly fetch?: Fetch;
}

/**
 * The HTTPS address of an object a table names as `s3://<bucket>/<key>`, path-style on the vended
 * endpoint, as R2 takes it. Any other address is returned as it is.
 */
export function objectUrl(endpoint: string, path: string): string {
  const match = /^s3a?:\/\/([^/]+)\/(.+)$/.exec(path);
  if (match === null) return path;
  return `${endpoint.replace(/\/+$/, "")}/${match[1]}/${match[2]}`;
}

/**
 * A table's files on R2, through R2's S3 API with the credentials Basin Catalog vended, every request
 * signed with SigV4 and sent through the given fetch.
 *
 * Every failure is a {@link BasinError}: a status classified as any other is, carrying `Retry-After` when R2 sent
 * one, and no answer as `network`.
 * A delete of an object already gone counts as done.
 */
export function createR2Storage(options: R2StorageOptions): IcebergStorage {
  const { config } = options;
  const fetcher = options.fetch ?? globalThis.fetch;
  const region = config["s3.region"] ?? "auto";

  async function call(method: string, path: string, body?: Uint8Array, extra: Record<string, string> = {}) {
    const url = objectUrl(config["s3.endpoint"], path);
    const headers = await signRequest(method, url, body, {
      accessKeyId: config["s3.access-key-id"],
      secretAccessKey: config["s3.secret-access-key"],
      ...(config["s3.session-token"] === undefined ? {} : { sessionToken: config["s3.session-token"] }),
      region,
      service: "s3",
      extraHeaders: extra,
    });
    let response: Response;
    try {
      response = await fetcher(url, { method, headers, ...(body === undefined ? {} : { body }) });
    } catch (error) {
      throw new BasinError("network", `${method} ${path} got no answer.`, { cause: error });
    }
    if (!response.ok && !(method === "DELETE" && response.status === 404)) {
      await response.body?.cancel();
      throw new BasinError(
        classifyFailure(response.status, ""),
        `${method} ${path} failed with HTTP ${response.status}.`,
        { status: response.status, ...retryAfterOf(response) },
      );
    }
    return response;
  }

  return {
    async reader(path, byteLength) {
      let length = byteLength;
      if (length === undefined) {
        const head = await call("HEAD", path);
        const header = head.headers.get("content-length");
        length = header === null ? Number.NaN : Number(header);
        if (!Number.isFinite(length)) {
          throw new BasinError("invalid_response", `HEAD ${path} answered with no content-length.`);
        }
      }
      const size = length;
      return {
        byteLength: size,
        async slice(start, end) {
          const range = `bytes=${start}-${(end ?? size) - 1}`;
          return (await call("GET", path, undefined, { range })).arrayBuffer();
        },
      };
    },
    writer(path) {
      // A ByteWriter from icebird's own resolver, which is the Writer its encoders take; only where
      // the bytes go on `finish` changes.
      const writer = urlResolver().writer?.(path);
      if (writer === undefined) throw new BasinError("refused", "icebird's resolver offers no writer.");
      writer.finish = async () => {
        await call("PUT", path, writer.getBytes().slice());
      };
      return writer;
    },
    async deleter(path) {
      await call("DELETE", path);
    },
  };
}
