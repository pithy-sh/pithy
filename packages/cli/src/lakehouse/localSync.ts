// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { LOCAL_ENVIRONMENT } from "@pithy-sh/core/src/naming/environment";
import { resolveWorkersFor } from "../project/composeFor";
import { type LocalLakehouseDeps, withLocalLakehouse } from "./local";
import { composedLakehouses, requireComposed } from "./project";

type LocalSyncReport = import("@pithy-sh/lakehouse/src/local/client").LocalSyncReport;

/**
 * Sync every lakehouse the project's Workers compose into the local store, from the definitions on disk now: through a
 * running `pithy dev`'s service, or a store opened here. Writes no lockfile and no binding.
 */
export async function syncLocalLakehouses(
  projectDir: string,
  deps: LocalLakehouseDeps = {},
): Promise<LocalSyncReport[]> {
  const definitions = [
    ...requireComposed(composedLakehouses(await resolveWorkersFor(LOCAL_ENVIRONMENT, { projectDir }))).values(),
  ].map((one) => one.definition);
  return withLocalLakehouse(projectDir, definitions, (client) => client.sync(definitions), {
    ...deps,
    presync: false,
  });
}
