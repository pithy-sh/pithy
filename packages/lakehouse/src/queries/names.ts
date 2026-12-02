// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

/** The run log's table name in a lakehouse: the key it is served under, `c.var.lakehouse.<name>.queryRuns`. */
export const QUERY_RUNS_TABLE = "queryRuns";

/** The Iceberg namespace the run log lives in, apart from every table the adopter declares. */
export const QUERY_RUNS_NAMESPACE = "pithy_lakehouse";
