// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { D1Database } from "@cloudflare/workers-types";
import type { PithyHonoEnv } from "@pithy-sh/core/src/capability/capability";
import { InternalError } from "@pithy-sh/core/src/error/pithyError";
import type { PublicIdentity } from "@pithy-sh/core/src/identity/publicIdentity";
import type { Context } from "hono";
import { assertBoardDefinition } from "../board/registry";
import {
  familyPrefix,
  type LeaderboardBoard,
  type LeaderboardConfig,
  type ResolvedBoard,
  resolveBoard,
} from "../config/config";
import type { LeaderboardDatabase } from "../data/tables";
import { deleteEntry, entryStore } from "../entry/store";
import {
  LeaderboardBoardNotFoundError,
  LeaderboardEntryNotFoundError,
  LeaderboardScoreRejectedError,
} from "../error/errors";
import { entriesAround, type RankedEntry, rankOf, topEntries } from "../rank/query";
import { windowKeyAt } from "../window/schedule";
import type { HideBody, SegmentBody, SubmitScoreBody, VisibilityBody } from "./schemas";

/**
 * The leaderboard handlers — pure functions over injected deps. Nothing here touches a Hono `Context`;
 * the routes unwrap the request and hand the pieces down, which is what makes every case below testable
 * without a request at all. Nothing here parses, either: the route line declares each shape with
 * `zValidator`, so a handler receives values that are already the type it names.
 */
export interface HandlerDeps {
  config: LeaderboardConfig;
  db: LeaderboardDatabase;
  /**
   * The D1 binding `db` runs over — this request's session — for a write that is more than one statement
   * and so must go through `d1.batch()` to be one transaction.
   */
  d1: D1Database;
  /** The authenticated player, from the core AuthContext seam. Never from the request body. */
  userId: string;
  now: () => Date;
  /** The request, handed to a family's `allow` hook. Required only to submit to a family that has one. */
  context?: Context<PithyHonoEnv>;
  /** Each player's public handle, from core's seam, for a read that asks for it. Absent is no handles. */
  publicIdentity?: PublicIdentity;
}

/** What a read may return beside each entry. */
export type ReadInclude = "handle" | undefined;

/** A ranked entry, with its player's handle when the read asked for it and the Worker has handles. */
export type PageEntry = RankedEntry & { handle?: string | null };

/**
 * `entries` with each player's handle beside them, in one lookup through the public-identity seam: null for a player
 * with none. Unchanged when the read did not ask, or when nothing in this Worker holds handles.
 */
async function withHandles<T extends { userId: string }>(
  deps: HandlerDeps,
  entries: T[],
  include: ReadInclude,
): Promise<(T & { handle?: string | null })[]> {
  const identity = deps.publicIdentity;
  if (include !== "handle" || !identity?.handles || entries.length === 0) return entries;
  const handles = await identity.handlesOf(entries.map((entry) => entry.userId));
  return entries.map((entry) => ({ ...entry, handle: handles.get(entry.userId) ?? null }));
}

/**
 * The board a key resolves to — configured, or an instance of a family — or a 404. Board keys and family
 * patterns come from config, so an unknown key is not a lookup miss.
 */
export function boardOr404(config: LeaderboardConfig, key: string): ResolvedBoard {
  const found = resolveBoard(config, key);
  if (!found) throw new LeaderboardBoardNotFoundError({ detail: `No board or family matches key "${key}".` });
  return found;
}

const board = (deps: HandlerDeps, key: string): ResolvedBoard => boardOr404(deps.config, key);

/**
 * Hold a submission to its family's `allow` hook. A refused id answers as a board that does not exist:
 * to the caller, an id the Worker does not know is exactly that.
 */
async function assertAllowed(deps: HandlerDeps, b: ResolvedBoard): Promise<void> {
  const allow = b.family?.allow;
  if (!allow) return;
  if (!deps.context) {
    throw new InternalError({
      detail: `Family "${b.family?.pattern}" has an allow hook, but no request context reached the submit handler.`,
    });
  }
  if (!(await allow(b.key, deps.context))) {
    throw new LeaderboardBoardNotFoundError({
      detail: `The allow hook of family "${b.family?.pattern}" refused "${b.key}".`,
    });
  }
}

/**
 * Which window a read applies to: the one the client named, or the one open now.
 *
 * A named window is not validated against the schedule. A key that never was a window simply selects no
 * entries, and letting a client read a closed window by key is the feature — that history is in the
 * adopter's own D1, retained on their terms.
 */
function readWindow(deps: HandlerDeps, b: LeaderboardBoard, requested: string | undefined): string {
  return requested ?? windowKeyAt(b.window, deps.now());
}

export interface BoardPage {
  board: string;
  window: string;
  entries: PageEntry[];
}

export async function submitScore(
  deps: HandlerDeps,
  boardKey: string,
  body: SubmitScoreBody,
): Promise<{ window: string }> {
  const b = board(deps, boardKey);
  const { score } = body;
  // Server-side bounds are the whole demonstrated anti-cheat baseline. Checked before anything is
  // written, so a rejected score leaves no trace on the board.
  if (b.min !== undefined && score < b.min) {
    throw new LeaderboardScoreRejectedError({ detail: `Score ${score} is below board "${b.key}" min ${b.min}.` });
  }
  if (b.max !== undefined && score > b.max) {
    throw new LeaderboardScoreRejectedError({ detail: `Score ${score} is above board "${b.key}" max ${b.max}.` });
  }
  await assertAllowed(deps, b);
  const now = deps.now();
  // Guard the board's immutable fields before the first write of each board, not after.
  await assertBoardDefinition(deps.db, b, now);
  const window = windowKeyAt(b.window, now);
  await entryStore(deps.db).submit(b, window, deps.userId, score, now, deps.config.visibleByDefault);
  return { window };
}

export async function readTop(
  deps: HandlerDeps,
  boardKey: string,
  query: { window?: string; limit: number; offset: number; include?: ReadInclude },
): Promise<BoardPage> {
  const b = board(deps, boardKey);
  const window = readWindow(deps, b, query.window);
  const entries = await topEntries(deps.db, b, window, query.limit, query.offset);
  return { board: b.key, window, entries: await withHandles(deps, entries, query.include) };
}

export async function readSegment(deps: HandlerDeps, boardKey: string, body: SegmentBody): Promise<BoardPage> {
  const b = board(deps, boardKey);
  const { userIds, limit, offset, window: requested } = body;
  const window = readWindow(deps, b, requested);
  const entries = await topEntries(deps.db, b, window, limit, offset, { segment: userIds });
  return { board: b.key, window, entries: await withHandles(deps, entries, body.include) };
}

export interface OwnRank {
  board: string;
  window: string;
  userId: string;
  score: number;
  rank: number | null;
  tier: string | null;
  visible: boolean;
  /** True when `rank` came from the stored column and may lag the score beside it. */
  rankStale: boolean;
  /** The caller's handle, with `include=handle` in a Worker that has handles; null when they have none. */
  handle?: string | null;
}

export async function readOwnRank(
  deps: HandlerDeps,
  boardKey: string,
  query: { window?: string; include?: ReadInclude },
): Promise<OwnRank> {
  const b = board(deps, boardKey);
  const window = readWindow(deps, b, query.window);
  const materialized = typeof deps.config.rank === "object";
  const own = await rankOf(deps.db, b, window, deps.userId, materialized);
  if (!own) {
    throw new LeaderboardEntryNotFoundError({
      detail: `User ${deps.userId} has no entry on board "${b.key}" in window ${window}.`,
    });
  }
  const [ranked] = await withHandles(
    deps,
    [
      {
        board: b.key,
        window,
        userId: deps.userId,
        score: own.entry.score,
        rank: own.rank,
        tier: own.tier,
        visible: own.entry.visible,
        rankStale: materialized,
      },
    ],
    query.include,
  );
  if (!ranked) throw new InternalError({ detail: "withHandles dropped the caller's own rank" });
  return ranked;
}

export async function readAround(
  deps: HandlerDeps,
  boardKey: string,
  query: { window?: string; radius: number; include?: ReadInclude },
): Promise<BoardPage> {
  const b = board(deps, boardKey);
  const window = readWindow(deps, b, query.window);
  const entries = await entriesAround(deps.db, b, window, deps.userId, query.radius);
  return { board: b.key, window, entries: await withHandles(deps, entries, query.include) };
}

export async function setOwnVisibility(
  deps: HandlerDeps,
  boardKey: string,
  query: { window?: string },
  body: VisibilityBody,
): Promise<{ visible: boolean }> {
  const b = board(deps, boardKey);
  const { visible } = body;
  const window = readWindow(deps, b, query.window);
  const updated = await entryStore(deps.db).setVisibility(b.key, window, deps.userId, visible);
  if (!updated) {
    throw new LeaderboardEntryNotFoundError({
      detail: `User ${deps.userId} has no entry on board "${b.key}" in window ${window} to make ${visible ? "visible" : "hidden"}.`,
    });
  }
  return { visible };
}

export async function hideEntry(
  deps: HandlerDeps,
  boardKey: string,
  targetUserId: string,
  query: { window?: string },
  body: HideBody,
): Promise<{ hidden: boolean }> {
  const b = board(deps, boardKey);
  const { hidden } = body;
  const window = readWindow(deps, b, query.window);
  const updated = await entryStore(deps.db).hide(b.key, window, targetUserId, hidden);
  if (!updated) {
    throw new LeaderboardEntryNotFoundError({
      message: "That entry does not exist.",
      detail: `No entry for user ${targetUserId} on board "${b.key}" in window ${window}.`,
    });
  }
  return { hidden };
}

export async function removeEntry(
  deps: HandlerDeps,
  boardKey: string,
  targetUserId: string,
  query: { window?: string },
): Promise<{ removed: boolean }> {
  const b = board(deps, boardKey);
  const window = readWindow(deps, b, query.window);
  const removed = await deleteEntry(deps.d1, b.key, window, targetUserId);
  if (!removed) {
    throw new LeaderboardEntryNotFoundError({
      message: "That entry does not exist.",
      detail: `No entry for user ${targetUserId} on board "${b.key}" in window ${window}.`,
    });
  }
  return { removed };
}

/** One board's shape, as a client renders it. */
interface BoardShapeSummary {
  store: string;
  direction: string;
  aggregation: string;
  window: string | null;
  tiers: Array<{ key: string; from: number }>;
}

function shapeSummary(b: Omit<LeaderboardBoard, "key">): BoardShapeSummary {
  return {
    // Always `d1` today; surfaced so a client can tell an exact board from a future approximate one.
    store: b.store,
    direction: b.direction,
    aggregation: b.aggregation,
    window: b.window ?? null,
    tiers: b.tiers?.map((t) => ({ key: t.key, from: t.from })) ?? [],
  };
}

/** The board set and the families, as configured — what a client needs to render a board picker. */
export function listBoards(deps: HandlerDeps): {
  boards: Array<BoardShapeSummary & { key: string }>;
  families: Array<BoardShapeSummary & { key: string; pattern: string }>;
} {
  return {
    boards: deps.config.boards.map((b) => ({ key: b.key, ...shapeSummary(b) })),
    families: deps.config.families.map((f) => ({ key: familyPrefix(f), pattern: f.pattern, ...shapeSummary(f) })),
  };
}
