// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { resolveDb } from "../data/binding";
import { handleDatabase } from "../data/tables";
import { handlesOf } from "./store";

/** What auth answers through core's `PublicIdentity` seam: each id's handle, over the env's auth database. */
export function handlesFor(
  env: Record<string, unknown>,
  database: string,
  userIds: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  return handlesOf(handleDatabase(resolveDb(env, database)), userIds);
}
