// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { decodeCursor, pageLimit, toPage } from "@pithy-sh/core/src/data/cursor";
import { HandleBlock } from "../data/handle";
import type { HandleDatabase } from "../data/tables";
import { foldHandle } from "./rule";

/** The handles an operator blocked, over `pithy_auth_handle_blocks`. `./reset.ts` is what writes one. */

/** The block on a folded handle, as a query: read on its own, or inside a write that must not take a blocked one. */
export function blockOn(db: HandleDatabase, folded: string) {
  return db.selectFrom("pithyAuthHandleBlocks").select("folded").where("folded", "=", folded);
}

/** Whether a folded handle is blocked. */
export async function isBlocked(db: HandleDatabase, folded: string): Promise<boolean> {
  return (await blockOn(db, folded).executeTakeFirst()) !== undefined;
}

/**
 * One page of the blocked handles, newest first. The cursor holds the block's id and never the handle, because a
 * cursor travels in a query string.
 */
export async function listHandleBlocks(
  db: HandleDatabase,
  options: { cursor?: string | undefined; limit?: number | undefined } = {},
): Promise<{ items: HandleBlock[]; nextCursor: string | null }> {
  const limit = pageLimit(options.limit);
  let query = db
    .selectFrom("pithyAuthHandleBlocks")
    .selectAll()
    .orderBy("id", "desc")
    .limit(limit + 1);
  const before = Number(decodeCursor(options.cursor)?.id ?? Number.NaN);
  if (Number.isFinite(before)) query = query.where("id", "<", before);
  const rows = (await query.execute()).map((row) => HandleBlock.parse(row));
  return toPage(rows, limit, (block) => ({ sort: block.id, id: block.id }));
}

/** Unblock a handle, folded as uniqueness folds it. Answers the block that was lifted, or null when there was none. */
export async function unblockHandle(db: HandleDatabase, handle: string): Promise<HandleBlock | null> {
  const row = await db
    .deleteFrom("pithyAuthHandleBlocks")
    .where("folded", "=", foldHandle(handle))
    .returningAll()
    .executeTakeFirst();
  return row ? HandleBlock.parse(row) : null;
}
