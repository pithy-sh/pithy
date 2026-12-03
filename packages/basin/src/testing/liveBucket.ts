// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { signRequest } from "icebird/src/sigv4.js";

/** How a live suite deletes the R2 bucket it made. */
export interface LiveBucket {
  readonly accountId: string;
  readonly token: string;
  readonly bucket: string;
  /** How long to keep trying before throwing. Eight minutes by default. */
  readonly timeoutMs?: number;
  /** Between attempts. Ten seconds by default. */
  readonly pauseMs?: number;
  readonly fetch?: typeof fetch;
}

const hex = (bytes: ArrayBuffer) =>
  [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");

/**
 * Delete a live suite's bucket, and keep at it until R2 answers 404 for it. Each attempt deletes every object, aborts
 * every incomplete multipart upload, which a deleted pipeline sink can leave behind some time after its delete and
 * which R2 refuses a bucket delete over (409, code 10008), then deletes the bucket. Uploads are listed and aborted
 * through R2's S3 API, signed with the token's own S3 credentials: its id, and the SHA-256 of its value.
 */
export async function deleteLiveBucket(options: LiveBucket): Promise<void> {
  const call = options.fetch ?? fetch;
  const api = `https://api.cloudflare.com/client/v4/accounts/${options.accountId}`;
  const cloudflare = async (method: string, path: string) => {
    const response = await call(`${api}${path}`, { method, headers: { authorization: `Bearer ${options.token}` } });
    const text = await response.text();
    return { status: response.status, json: text === "" ? null : (JSON.parse(text) as unknown) };
  };
  const verified = (await cloudflare("GET", "/tokens/verify")).json as { result?: { id?: string } } | null;
  const secret = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(options.token)));
  const s3 = async (method: string, path: string) => {
    const url = `https://${options.accountId}.r2.cloudflarestorage.com${path}`;
    const headers = await signRequest(method, url, undefined, {
      accessKeyId: verified?.result?.id ?? "",
      secretAccessKey: secret,
      region: "auto",
      service: "s3",
    });
    const response = await call(url, { method, headers });
    return { status: response.status, text: await response.text() };
  };

  const deadline = Date.now() + (options.timeoutMs ?? 8 * 60_000);
  for (;;) {
    if ((await cloudflare("GET", `/r2/buckets/${options.bucket}`)).status === 404) return;
    for (let round = 0; round < 20; round += 1) {
      const listed = (await cloudflare("GET", `/r2/buckets/${options.bucket}/objects?per_page=1000`)).json as {
        result?: { key: string }[];
      } | null;
      const objects = listed?.result ?? [];
      if (objects.length === 0) break;
      for (const object of objects) {
        await cloudflare("DELETE", `/r2/buckets/${options.bucket}/objects/${encodeURIComponent(object.key)}`);
      }
    }
    const uploads = await s3("GET", `/${options.bucket}?uploads`);
    if (uploads.status === 200) {
      for (const [upload] of uploads.text.matchAll(/<Upload>.*?<\/Upload>/gs)) {
        const key = /<Key>(.*?)<\/Key>/s.exec(upload)?.[1];
        const uploadId = /<UploadId>(.*?)<\/UploadId>/s.exec(upload)?.[1];
        if (key === undefined || uploadId === undefined) continue;
        await s3("DELETE", `/${options.bucket}/${key}?uploadId=${encodeURIComponent(uploadId)}`);
      }
    }
    await cloudflare("DELETE", `/r2/buckets/${options.bucket}`);
    if ((await cloudflare("GET", `/r2/buckets/${options.bucket}`)).status === 404) return;
    if (Date.now() > deadline) throw new Error(`The bucket ${options.bucket} was still there after every attempt.`);
    await new Promise((resolve) => setTimeout(resolve, options.pauseMs ?? 10_000));
  }
}
