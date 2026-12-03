// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { creatorOf, type SavedQueryRecord } from "../data/records";
import { ownerOf, type ScheduleRecord } from "../data/schedule";
import type { RunStats } from "../queries/stats";
import { cadenceOf } from "../schedules/cadence";
import type { QueryStatsView, SavedQueryView, ScheduleStatsView, ScheduleView } from "./responses";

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
    refused: stats.refused,
    skipped: stats.skipped,
    rowsWritten: stats.rowsWritten,
  };
}

/** A schedule as a caller sees it. */
export function scheduleView(record: ScheduleRecord): ScheduleView {
  return {
    id: record.id,
    query: record.queryName,
    target: record.target,
    cadence: cadenceOf(record.cadence, record.offsetMinutes),
    window: { from: record.windowFrom, to: record.windowTo },
    arguments: record.arguments,
    organizationId: record.organizationId,
    owner: ownerOf(record),
    maxBytesScanned: record.maxBytesScanned,
    status: record.status,
    pausedReason: record.pausedReason,
    pausedAt: record.pausedAt?.toISOString() ?? null,
    nextWindowStart: record.nextWindowStart.toISOString(),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

/** A schedule's statistics as a caller sees them. */
export function scheduleStatsView(id: string, stats: RunStats): ScheduleStatsView {
  return {
    id,
    runs: stats.runs,
    failures: stats.failures,
    refused: stats.refused,
    skipped: stats.skipped,
    bytesScanned: stats.bytesScanned,
    rowsWritten: stats.rowsWritten,
    durationMs: stats.durationMs,
    lastRanAt: stats.lastRanAt?.toISOString() ?? null,
  };
}
