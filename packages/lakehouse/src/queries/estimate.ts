// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { UpstreamError } from "@pithy-sh/core/src/error/pithyError";

/** What a query would scan, read from Basin's plan before it runs. */
export interface CostEstimate {
  /** Bytes the plan's scan nodes would read, summed. Basin bills on bytes scanned. */
  readonly bytes: number;
  /** Rows the plan's scan nodes estimate, summed. */
  readonly rowsEstimate: number;
}

/** A plan node that scans a table: `bytes` and `rows_estimate`, both numbers. */
interface ScanNode {
  readonly bytes: number;
  readonly rows_estimate: number;
}

function isScanNode(value: Record<string, unknown>): value is Record<string, unknown> & ScanNode {
  return typeof value.bytes === "number" && typeof value.rows_estimate === "number";
}

/** Every scan node in a plan, at any depth: a union reads one table per version, each its own node. */
function scanNodes(value: unknown, found: ScanNode[] = []): ScanNode[] {
  if (Array.isArray(value)) {
    for (const item of value) scanNodes(item, found);
  } else if (typeof value === "object" && value !== null) {
    const node = value as Record<string, unknown>;
    if (isScanNode(node)) found.push(node);
    for (const child of Object.values(node)) scanNodes(child, found);
  }
  return found;
}

function unreadable(detail: string): never {
  throw new UpstreamError({ message: "Basin returned a plan the estimate cannot read. Nothing ran.", detail });
}

/**
 * The cost of a query, from the rows `EXPLAIN FORMAT JSON` returned for it: each row's `plan` is a JSON document, and
 * every node in it carrying a numeric `bytes` and `rows_estimate` is a scan. The explain itself scans nothing. A plan
 * that holds no scan node is refused rather than read as free, since a cap that cannot measure must not pass.
 */
export function planEstimate(rows: readonly Record<string, unknown>[]): CostEstimate {
  const nodes: ScanNode[] = [];
  for (const row of rows) {
    const plan = row.plan;
    let parsed: unknown = plan;
    if (typeof plan === "string") {
      try {
        parsed = JSON.parse(plan) as unknown;
      } catch {
        unreadable("an EXPLAIN FORMAT JSON row's plan is not JSON");
      }
    }
    scanNodes(parsed, nodes);
  }
  if (nodes.length === 0) unreadable(`EXPLAIN FORMAT JSON returned ${rows.length} rows and no scan node`);
  return {
    bytes: nodes.reduce((sum, node) => sum + node.bytes, 0),
    rowsEstimate: nodes.reduce((sum, node) => sum + node.rows_estimate, 0),
  };
}
