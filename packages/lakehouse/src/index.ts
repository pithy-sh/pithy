// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

/**
 * The package entrypoint `pithy add lakehouse` wires into `pithy.config.ts`: the capability factory, and the one call
 * that declares a lakehouse. Tables are declared with `defineTable` from `@pithy-sh/basin/src/table/define`.
 */

export { isLakehouseCapability, type LakehouseCapability, lakehouse } from "./capability";
export { defineLakehouse, type LakehouseDefinition } from "./define/lakehouse";
