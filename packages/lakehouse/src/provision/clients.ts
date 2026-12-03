// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type CatalogClient, createCatalogClient } from "@pithy-sh/basin/src/catalog/client";
import { createPipelinesClient, type PipelinesClient } from "@pithy-sh/basin/src/pipelines/client";
import type { Fetch } from "@pithy-sh/basin/src/rest/http";
import { type CutoverProbe, createCutoverProbe } from "@pithy-sh/basin/src/sync/cutover";

/**
 * The live Basin clients a sync runs on, with the operator's credential. `@pithy-sh/basin` owns its own Basin REST
 * client, so the CLI reaches Basin through this and never through `@pithy-sh/cloudflare`.
 */
export function basinClients(options: { readonly accountId: string; readonly token: string; readonly fetch?: Fetch }): {
  readonly pipelines: PipelinesClient;
  catalog(bucket: string): CatalogClient;
  cutover(bucket: string): CutoverProbe;
} {
  const fetch = options.fetch === undefined ? {} : { fetch: options.fetch };
  return {
    pipelines: createPipelinesClient({ accountId: options.accountId, token: options.token, ...fetch }),
    catalog: (bucket) => createCatalogClient({ accountId: options.accountId, bucket, token: options.token, ...fetch }),
    cutover: (bucket) => createCutoverProbe({ accountId: options.accountId, bucket, token: options.token, ...fetch }),
  };
}
