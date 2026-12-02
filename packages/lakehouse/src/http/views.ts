// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { creatorOf, type SavedQueryRecord } from "../data/records";
import type { RunStats } from "../queries/stats";
import type { QueryStatsView, SavedQueryView } from "./responses";

/** A saved query as a caller sees it. */
export function savedQueryView(record: SavedQueryRecord): SavedQueryView {
  return {
    name: record.name,
    purpose: record.purpose,
    power: record.power,
    query: record.query,
    parameters: record.parameters,
    maxBytesScanned: record.maxBytesScanned,
    createdBy: creatorOf(record),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

/** A saved query's statistics as a caller sees them. */
export function statsView(name: string, stats: RunStats): QueryStatsView {
  return {
    name,
    runs: stats.runs,
    failures: stats.failures,
    bytesScanned: stats.bytesScanned,
    durationMs: stats.durationMs,
    lastRanAt: stats.lastRanAt?.toISOString() ?? null,
  };
}
